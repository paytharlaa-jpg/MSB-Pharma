import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { proformaPayload, loadProforma, PROFORMA_STATUSES } from "@/lib/proforma-data";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "proformas");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const proforma = await loadProforma((await params).id);
  if (!proforma) return NextResponse.json({ error: "Proforma not found" }, { status: 404 });
  return NextResponse.json({ success: true, proforma });
}

export async function PUT(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "proformas", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id } = await params;
    const body = await request.json();
    const existing = await prisma.proformaInvoice.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Proforma not found" }, { status: 404 });
    const statuses: readonly string[] = PROFORMA_STATUSES;
    if (body.status && Object.keys(body).length === 1) {
      if (!statuses.includes(body.status)) return NextResponse.json({ error: "Invalid status" }, { status: 400 });
      const updated = await prisma.proformaInvoice.update({ where: { id }, data: { status: body.status } });
      await createAuditLog({ entityType: "PROFORMA", entityId: id, action: "STATUS_CHANGE", performedByUserId: user.id, userEmail: user.email, details: { proformaNumber: existing.proformaNumber, to: body.status } });
      return NextResponse.json({ success: true, proforma: updated });
    }
    const { header, items } = await proformaPayload(body);
    if (!header.buyerName) return NextResponse.json({ error: "Buyer name is required" }, { status: 400 });
    if (!items.length) return NextResponse.json({ error: "Add at least one product with a quantity" }, { status: 400 });
    const updated = await prisma.$transaction(async (tx) => {
      await tx.proformaItem.deleteMany({ where: { proformaId: id } });
      return tx.proformaInvoice.update({ where: { id }, data: { ...header, items: { create: items } } });
    });
    await createAuditLog({ entityType: "PROFORMA", entityId: id, action: "UPDATE", performedByUserId: user.id, userEmail: user.email, details: { proformaNumber: updated.proformaNumber, grandTotal: updated.grandTotal } });
    return NextResponse.json({ success: true, proforma: updated });
  } catch (error) {
    console.error("Proforma PUT error:", error);
    return NextResponse.json({ error: "Failed to update proforma invoice" }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "proformas", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const existing = await prisma.proformaInvoice.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Proforma not found" }, { status: 404 });
  await prisma.proformaInvoice.delete({ where: { id } });
  await createAuditLog({ entityType: "PROFORMA", entityId: id, action: "DELETE", performedByUserId: user.id, userEmail: user.email, details: { proformaNumber: existing.proformaNumber } });
  return NextResponse.json({ success: true });
}
