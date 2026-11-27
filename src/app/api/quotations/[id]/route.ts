import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { quotationPayload, loadQuotation, QUOTATION_STATUSES } from "@/lib/quotation-data";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "quotations");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const quotation = await loadQuotation((await params).id);
  if (!quotation) return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
  return NextResponse.json({ success: true, quotation });
}

export async function PUT(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "quotations", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id } = await params;
    const body = await request.json();
    const existing = await prisma.quotation.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
    const statuses: readonly string[] = QUOTATION_STATUSES;

    // Status-only change (Sent / Accepted / Rejected / Expired)
    if (body.status && Object.keys(body).length === 1) {
      if (!statuses.includes(body.status)) return NextResponse.json({ error: "Invalid status" }, { status: 400 });
      const updated = await prisma.quotation.update({ where: { id }, data: { status: body.status } });
      await createAuditLog({
        entityType: "QUOTATION",
        entityId: id,
        action: "STATUS_CHANGE",
        performedByUserId: user.id,
        userEmail: user.email,
        details: { quotationNumber: existing.quotationNumber, from: existing.status, to: body.status },
      });
      return NextResponse.json({ success: true, quotation: updated });
    }

    const { header, items } = await quotationPayload(body);
    if (!items.length) return NextResponse.json({ error: "Add at least one product with a quantity" }, { status: 400 });
    const updated = await prisma.$transaction(async (tx) => {
      await tx.quotationItem.deleteMany({ where: { quotationId: id } });
      return tx.quotation.update({
        where: { id },
        data: {
          ...header,
          validUntilDate: header.validUntilDate ?? existing.validUntilDate,
          customerId: body.customerId ? String(body.customerId) : existing.customerId,
          status: statuses.includes(body.status) ? body.status : existing.status,
          items: { create: items },
        },
      });
    });
    await createAuditLog({
      entityType: "QUOTATION",
      entityId: id,
      action: "UPDATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { quotationNumber: updated.quotationNumber, grandTotal: updated.grandTotal },
    });
    return NextResponse.json({ success: true, quotation: updated });
  } catch (error) {
    console.error("Quotation PUT error:", error);
    return NextResponse.json({ error: "Failed to update quotation" }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "quotations", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const existing = await prisma.quotation.findUnique({ where: { id }, include: { _count: { select: { invoices: true, proformas: true } } } });
  if (!existing) return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
  if (existing._count.invoices || existing._count.proformas) {
    return NextResponse.json({ error: "This quotation already has a proforma or invoice. Mark it Rejected / Expired instead." }, { status: 400 });
  }
  await prisma.quotation.delete({ where: { id } });
  await createAuditLog({ entityType: "QUOTATION", entityId: id, action: "DELETE", performedByUserId: user.id, userEmail: user.email, details: { quotationNumber: existing.quotationNumber } });
  return NextResponse.json({ success: true });
}
