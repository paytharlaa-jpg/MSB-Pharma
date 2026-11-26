import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";

export async function GET() {
  try {
    let settings = await prisma.siteSettings.findUnique({
      where: { id: "default" },
    });

    if (!settings) {
      settings = await prisma.siteSettings.create({
        data: { id: "default" },
      });
    }

    return NextResponse.json({ success: true, settings });
  } catch (error: unknown) {
    console.error("Settings GET error:", error);
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Access denied. Admin privileges required." }, { status: 403 });
    }

    const body = await request.json();
    const {
      companyName,
      phone,
      email,
      address,
      gstNumber,
      panNumber,
      bankDetails,
      invoiceTerms,
      quotationTerms,
      enquiryNotificationEmail,
    } = body;

    const settings = await prisma.siteSettings.upsert({
      where: { id: "default" },
      update: {
        companyName: companyName?.trim(),
        phone: phone?.trim(),
        email: email?.trim(),
        address: address?.trim(),
        gstNumber: gstNumber?.trim(),
        panNumber: panNumber?.trim(),
        bankDetails: bankDetails?.trim(),
        invoiceTerms: invoiceTerms?.trim(),
        quotationTerms: quotationTerms?.trim(),
        enquiryNotificationEmail: enquiryNotificationEmail?.trim(),
      },
      create: {
        id: "default",
        companyName: companyName?.trim() || "MSB PHARMACHEM",
        phone: phone?.trim() || "+91 8008335333",
        email: email?.trim() || "mohank9@gmail.com",
        address: address?.trim(),
        gstNumber: gstNumber?.trim(),
        panNumber: panNumber?.trim(),
        bankDetails: bankDetails?.trim(),
        invoiceTerms: invoiceTerms?.trim(),
        quotationTerms: quotationTerms?.trim(),
        enquiryNotificationEmail: enquiryNotificationEmail?.trim(),
      },
    });

    await createAuditLog({
      entityType: "SETTINGS",
      entityId: "default",
      action: "UPDATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { companyName: settings.companyName, gstNumber: settings.gstNumber },
    });

    return NextResponse.json({ success: true, settings });
  } catch (error: unknown) {
    console.error("Settings PUT error:", error);
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
  }
}
