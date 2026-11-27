import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { refreshPoPayments } from "@/lib/po-data";
import { parseDate, str, toNum } from "@/lib/doc-totals";

type Ctx = { params: Promise<{ id: string }> };

/** Records a payment made to the supplier against this PO. */
export async function POST(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "purchasing", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const body = await request.json();
  const po = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!po) return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
  const amount = toNum(body.amount);
  if (amount <= 0) return NextResponse.json({ error: "Enter the amount paid" }, { status: 400 });
  const due = Math.max(po.totalAmount - po.paidAmount, 0);
  if (amount > due + 0.5) return NextResponse.json({ error: `Amount is more than the balance due (Rs. ${due.toFixed(2)})` }, { status: 400 });
  await prisma.$transaction(async (tx) => {
    await tx.purchasePayment.create({
      data: {
        purchaseOrderId: id,
        amount,
        paymentDate: parseDate(body.paymentDate) ?? new Date(),
        paymentMethod: str(body.paymentMethod) || "NEFT/RTGS",
        referenceNumber: str(body.referenceNumber),
        notes: str(body.notes),
      },
    });
    if (body.paymentDueDate !== undefined) await tx.purchaseOrder.update({ where: { id }, data: { paymentDueDate: parseDate(body.paymentDueDate) } });
    await refreshPoPayments(tx, id);
  });
  await createAuditLog({ entityType: "PURCHASE_ORDER", entityId: id, action: "PAYMENT", performedByUserId: user.id, userEmail: user.email, details: { poNumber: po.poNumber, amount } });
  return NextResponse.json({ success: true });
}

/** Removes a wrongly entered payment: DELETE ?paymentId=… */
export async function DELETE(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "purchasing", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const paymentId = new URL(request.url).searchParams.get("paymentId");
  const payment = paymentId ? await prisma.purchasePayment.findFirst({ where: { id: paymentId, purchaseOrderId: id } }) : null;
  if (!payment) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  await prisma.$transaction(async (tx) => {
    await tx.purchasePayment.delete({ where: { id: payment.id } });
    await refreshPoPayments(tx, id);
  });
  await createAuditLog({ entityType: "PURCHASE_ORDER", entityId: id, action: "PAYMENT_DELETE", performedByUserId: user.id, userEmail: user.email, details: { amount: payment.amount } });
  return NextResponse.json({ success: true });
}
