import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { poPayload, loadPurchaseOrder, poGrnMatch, paymentStatusFor, PO_STATUSES } from "@/lib/po-data";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "purchasing");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const po = await loadPurchaseOrder((await params).id);
  if (!po) return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
  return NextResponse.json({ success: true, purchaseOrder: { ...po, grnMatch: poGrnMatch(po), dueAmount: Math.max(po.totalAmount - po.paidAmount, 0) } });
}

export async function PUT(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "purchasing", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id } = await params;
    const body = await request.json();
    const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
    const statuses: readonly string[] = PO_STATUSES;

    if (body.status && Object.keys(body).length === 1) {
      if (!statuses.includes(body.status)) return NextResponse.json({ error: "Invalid status" }, { status: 400 });
      const updated = await prisma.purchaseOrder.update({ where: { id }, data: { status: body.status } });
      await createAuditLog({ entityType: "PURCHASE_ORDER", entityId: id, action: "STATUS_CHANGE", performedByUserId: user.id, userEmail: user.email, details: { poNumber: existing.poNumber, from: existing.status, to: body.status } });
      return NextResponse.json({ success: true, purchaseOrder: updated });
    }

    const { header, items } = await poPayload(body);
    if (!items.length) return NextResponse.json({ error: "Add at least one material with a quantity" }, { status: 400 });
    const updated = await prisma.$transaction(async (tx) => {
      await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });
      return tx.purchaseOrder.update({
        where: { id },
        data: {
          ...header,
          supplierId: body.supplierId ? String(body.supplierId) : existing.supplierId,
          status: statuses.includes(body.status) ? body.status : existing.status,
          paymentStatus: paymentStatusFor(header.totalAmount, existing.paidAmount),
          items: { create: items },
        },
      });
    });
    await createAuditLog({ entityType: "PURCHASE_ORDER", entityId: id, action: "UPDATE", performedByUserId: user.id, userEmail: user.email, details: { poNumber: updated.poNumber, total: updated.totalAmount } });
    return NextResponse.json({ success: true, purchaseOrder: updated });
  } catch (error) {
    console.error("PO PUT error:", error);
    return NextResponse.json({ error: "Failed to update purchase order" }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "purchasing", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const existing = await prisma.purchaseOrder.findUnique({ where: { id }, include: { _count: { select: { goodsReceiptNotes: true, payments: true } } } });
  if (!existing) return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
  if (existing._count.goodsReceiptNotes || existing._count.payments) {
    return NextResponse.json({ error: "This PO has GRNs or payments recorded. Cancel it instead of deleting." }, { status: 400 });
  }
  await prisma.purchaseOrder.delete({ where: { id } });
  await createAuditLog({ entityType: "PURCHASE_ORDER", entityId: id, action: "DELETE", performedByUserId: user.id, userEmail: user.email, details: { poNumber: existing.poNumber } });
  return NextResponse.json({ success: true });
}
