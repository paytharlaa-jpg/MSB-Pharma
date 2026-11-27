import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { createStaffEnquiry } from "@/lib/enquiry-create";
import { notifyLeadAssigned } from "@/lib/lead-notify";

/** POST: staff adds an enquiry received by phone, email, WhatsApp, visit, etc. */
export async function POST(request: Request) {
  const user = await requireModule(request, "enquiries", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const b = await request.json();
    const contactName = typeof b.contactName === "string" ? b.contactName.trim() : "";
    if (!contactName) return NextResponse.json({ error: "Contact name is required" }, { status: 400 });
    if (!(b.phone || "").trim() && !(b.email || "").trim()) return NextResponse.json({ error: "Enter a phone number or an email" }, { status: 400 });
    if (!(b.productOfInterest || "").trim()) return NextResponse.json({ error: "Product of interest is required" }, { status: 400 });
    const qty = Number(b.requestedQuantity);
    const enquiry = await createStaffEnquiry(prisma, {
      date: b.date ? new Date(b.date) : undefined,
      contactName,
      companyName: b.companyName,
      email: b.email,
      phone: b.phone,
      productOfInterest: b.productOfInterest,
      category: b.category,
      requestedQuantity: isNaN(qty) || !qty ? undefined : qty,
      unit: b.unit,
      source: b.source,
      status: b.status,
      assignedToName: b.assignedToName,
      message: b.message,
    });
    if (enquiry.assignedToName) await notifyLeadAssigned(enquiry, enquiry.assignedToName, user);
    await createAuditLog({ entityType: "ENQUIRY", entityId: enquiry.id, action: "CREATE", performedByUserId: user.id, userEmail: user.email, details: { enquiryNumber: enquiry.enquiryNumber, source: enquiry.source } });
    return NextResponse.json({ success: true, enquiry });
  } catch (error) {
    console.error("Manual enquiry error:", error);
    return NextResponse.json({ error: "Failed to add enquiry" }, { status: 500 });
  }
}
