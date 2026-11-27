import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { generateDocumentNumber } from "@/lib/document-number";
import { createAuditLog } from "@/lib/audit";
import { notifyLeadAssigned } from "@/lib/lead-notify";
import { sendNotificationEmail, buildNewEnquiryEmailHtml } from "@/lib/email-service";
import { getWhatsAppClickToChatUrl } from "@/lib/whatsapp-service";

export async function GET(request: Request) {
  try {
    const user = await requireModule(request, "enquiries");
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const assignedTo = searchParams.get("assignedTo");

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: any = {};

    if (status && status !== "ALL") {
      where.status = status;
    }

    if (assignedTo && assignedTo !== "ALL") {
      where.assignedToUserId = assignedTo === "UNASSIGNED" ? null : assignedTo;
    }

    if (startDate && endDate) {
      where.createdAt = {
        gte: new Date(startDate),
        lte: new Date(endDate),
      };
    }

    if (search) {
      where.OR = [
        { enquiryNumber: { contains: search, mode: "insensitive" } },
        { contactName: { contains: search, mode: "insensitive" } },
        { companyName: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
        { productOfInterest: { contains: search, mode: "insensitive" } },
        { assignedToName: { contains: search, mode: "insensitive" } },
      ];
    }

    const enquiries = await prisma.enquiry.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        assignedTo: {
          select: { id: true, name: true, email: true },
        },
        enquiryNotes: {
          include: {
            author: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    return NextResponse.json({ success: true, enquiries });
  } catch (error: unknown) {
    console.error("Enquiries GET error:", error);
    return NextResponse.json({ error: "Failed to fetch enquiries" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      contactName,
      companyName,
      businessType,
      email,
      phone,
      productOfInterest,
      category,
      requestedQuantity,
      unit,
      message,
    } = body;

    if (!contactName || !email || !phone || !message) {
      return NextResponse.json(
        { error: "Contact name, email, phone number, and message are required." },
        { status: 400 }
      );
    }

    if (typeof productOfInterest !== "string" || productOfInterest.trim().length < 2) {
      return NextResponse.json(
        { error: "Please enter the product of interest (API name, CAS number or intermediate)." },
        { status: 400 }
      );
    }

    const enquiryNumber = await generateDocumentNumber("ENQ");

    const enquiry = await prisma.enquiry.create({
      data: {
        enquiryNumber,
        contactName: contactName.trim(),
        companyName: companyName?.trim() || null,
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        productOfInterest: productOfInterest?.trim() || null,
        category: category?.trim() || null,
        requestedQuantity: requestedQuantity ? Number(requestedQuantity) : null,
        unit: unit || "KG",
        message: message.trim(),
        notes: businessType ? `Business Type: ${businessType}` : null,
        status: "NEW",
        source: "WEBSITE",
      },
    });

    // 1. Send email notification to configured recipient (default: paytharlaa@gmail.com)
    try {
      const siteSettings = await prisma.siteSettings.findUnique({ where: { id: "default" } });
      const adminEmail = siteSettings?.enquiryNotificationEmail || process.env.EMAIL_ADMIN_RECIPIENT || "paytharlaa@gmail.com";
      await sendNotificationEmail({
        to: adminEmail,
        subject: `New Commercial Enquiry: ${enquiryNumber} - ${contactName}`,
        html: buildNewEnquiryEmailHtml(enquiry),
      });
    } catch (emailErr) {
      console.error("Failed to send enquiry notification email (enquiry preserved):", emailErr);
    }

    // 2. Create durable in-panel notifications for Super Admin and Sales staff
    try {
      const eligibleStaff = await prisma.user.findMany({
        where: {
          isActive: true,
          // New website enquiries go to the admin only; employees are notified when a lead is assigned to them
          role: "SUPER_ADMIN",
        },
        select: { id: true },
      });

      for (const staff of eligibleStaff) {
        await prisma.notification.create({
          data: {
            userId: staff.id,
            type: "ENQUIRY",
            title: `New Enquiry ${enquiryNumber}`,
            message: `${contactName} (${companyName || "Direct Client"}) requested ${requestedQuantity || ""} ${unit || ""} of ${productOfInterest || "Pharma Products"}.`,
            link: "/dashboard/enquiries",
            entityId: enquiry.id,
          },
        });
      }
    } catch (notifErr) {
      console.error("Failed to create in-panel notification:", notifErr);
    }

    // 3. Audit log
    await createAuditLog({
      entityType: "ENQUIRY",
      entityId: enquiry.id,
      action: "CREATE",
      performedByUserId: null,
      userEmail: enquiry.email,
      details: { enquiryNumber, productOfInterest, contactName },
    });

    // Return created enquiry with WhatsApp click-to-chat deep link
    const whatsappUrl = getWhatsAppClickToChatUrl({
      productName: productOfInterest || undefined,
      enquiryNumber,
    });

    return NextResponse.json({
      success: true,
      message: "Enquiry submitted successfully. Our commercial sales team will respond promptly.",
      enquiry,
      whatsappUrl,
    });
  } catch (error: unknown) {
    console.error("Enquiry POST error:", error);
    return NextResponse.json({ error: "Failed to submit enquiry" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireModule(request, "enquiries", { write: true });
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { id, status, assignedToUserId, assignedToName, notes } = body;

    if (!id) {
      return NextResponse.json({ error: "Enquiry ID required" }, { status: 400 });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: any = {};
    if (status) data.status = status;
    if (assignedToUserId !== undefined) data.assignedToUserId = assignedToUserId || null;
    if (notes !== undefined) data.notes = notes;
    if (assignedToName !== undefined) {
      const name = typeof assignedToName === "string" ? assignedToName.trim().slice(0, 80) : "";
      data.assignedToName = name || null;
    }

    const before = await prisma.enquiry.findUnique({ where: { id }, select: { assignedToName: true } });
    // Name cleared or changed to someone else: drop the old account link (re-linked below)
    if (assignedToName !== undefined && assignedToUserId === undefined && (data.assignedToName ?? null) !== (before?.assignedToName ?? null)) data.assignedToUserId = null;
    const updated = await prisma.enquiry.update({
      where: { id },
      data,
      include: {
        assignedTo: { select: { id: true, name: true, email: true } },
      },
    });

    // Tell the employee a lead was assigned to them (only when the assignee actually changed)
    if (data.assignedToName && data.assignedToName !== before?.assignedToName) {
      await notifyLeadAssigned(updated, data.assignedToName, user);
    }

    await createAuditLog({
      entityType: "ENQUIRY",
      entityId: id,
      action: "STATUS_UPDATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { newStatus: status, assignedToUserId, assignedToName },
    });

    return NextResponse.json({ success: true, enquiry: updated });
  } catch (error: unknown) {
    console.error("Enquiry PATCH error:", error);
    return NextResponse.json({ error: "Failed to update enquiry" }, { status: 500 });
  }
}
