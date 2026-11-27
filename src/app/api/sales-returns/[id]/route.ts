import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { returnPayload, loadReturn } from "@/lib/export-data";
import { postReturnStock } from "@/lib/doc-stock";
import { reverseStock } from "@/lib/stock";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "sales-returns");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const salesReturn = await loadReturn((await params).id);
  if (!salesReturn) return NextResponse.json({ error: "Sales return not found" }, { status: 404 });
  return NextResponse.json({ success: true, salesReturn });
}

export async function PUT(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "sales-returns", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id } = await params;
    const existing = await prisma.salesReturn.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Sales return not found" }, { status: 404 });
    const { header, items } = returnPayload(await request.json());
    if (!header.customerName) return NextResponse.json({ error: "Customer name is required" }, { status: 400 });
    if (!items.length) return NextResponse.json({ error: "Add at least one returned product with quantity" }, { status: 400 });
    const updated = await prisma.$transaction(async (tx) => {
      await tx.salesReturnItem.deleteMany({ where: { salesReturnId: id } });
      const r = await tx.salesReturn.update({ where: { id }, data: { ...header, items: { create: items } } });
      await postReturnStock(tx, id, user.id);
      return r;
    });
    await createAuditLog({ entityType: "SALES_RETURN", entityId: id, action: "UPDATE", performedByUserId: user.id, userEmail: user.email, details: { returnNumber: updated.returnNumber } });
    return NextResponse.json({ success: true, salesReturn: updated });
  } catch (error) {
    console.error("Sales return PUT error:", error);
    return NextResponse.json({ error: "Failed to update sales return" }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "sales-returns", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const existing = await prisma.salesReturn.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Sales return not found" }, { status: 404 });
  await prisma.$transaction(async (tx) => {
    await reverseStock(tx, "SALES_RETURN", id);
    await tx.salesReturn.delete({ where: { id } });
  });
  await createAuditLog({ entityType: "SALES_RETURN", entityId: id, action: "DELETE", performedByUserId: user.id, userEmail: user.email, details: { returnNumber: existing.returnNumber } });
  return NextResponse.json({ success: true });
}
