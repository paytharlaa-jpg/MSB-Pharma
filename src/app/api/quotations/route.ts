import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { generateDocumentNumber } from "@/lib/document-number";
import { createAuditLog } from "@/lib/audit";
import { quotationPayload, QUOTATION_INCLUDE } from "@/lib/quotation-data";

export async function GET(request: Request) {
  const user = await requireModule(request, "quotations");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const q = searchParams.get("q")?.trim();
    const where: Record<string, unknown> = {};
    if (status && status !== "ALL") where.status = status;
    if (q) where.OR = [{ quotationNumber: { contains: q, mode: "insensitive" } }, { customer: { name: { contains: q, mode: "insensitive" } } }, { enquiryRef: { contains: q, mode: "insensitive" } }];
    const quotations = await prisma.quotation.findMany({ where, orderBy: { createdAt: "desc" }, include: QUOTATION_INCLUDE });
    return NextResponse.json({ success: true, quotations });
  } catch (error) {
    console.error("Quotations GET error:", error);
    return NextResponse.json({ error: "Failed to fetch quotations" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await requireModule(request, "quotations", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await request.json();
    if (!body.customerId) return NextResponse.json({ error: "Customer is required" }, { status: 400 });
    const customer = await prisma.customer.findUnique({ where: { id: String(body.customerId) } });
    if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    if (customer.isBlocked) return NextResponse.json({ error: `Customer "${customer.name}" is blocked: ${customer.blockReason || "contact the admin"}` }, { status: 400 });
    const { header, items } = await quotationPayload(body);
    if (!items.length) return NextResponse.json({ error: "Add at least one product with a quantity" }, { status: 400 });
    if (!header.validUntilDate) {
      const d = new Date();
      d.setDate(d.getDate() + 15);
      header.validUntilDate = d;
    }
    const quotation = await prisma.$transaction(async (tx) => {
      const quotationNumber = await generateDocumentNumber("QTN", tx);
      return tx.quotation.create({
        data: {
          ...header,
          quotationNumber,
          customerId: customer.id,
          status: ["DRAFT", "SENT"].includes(body.status) ? body.status : "DRAFT",
          createdByUserId: user.id,
          items: { create: items },
        },
      });
    });
    await createAuditLog({
      entityType: "QUOTATION",
      entityId: quotation.id,
      action: "CREATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { quotationNumber: quotation.quotationNumber, customer: customer.name, grandTotal: quotation.grandTotal },
    });
    return NextResponse.json({ success: true, quotation });
  } catch (error) {
    console.error("Quotation POST error:", error);
    return NextResponse.json({ error: "Failed to create quotation" }, { status: 500 });
  }
}
