import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { exportPayload, loadExport } from "@/lib/export-data";
import { postExportStock } from "@/lib/doc-stock";
import { reverseStock } from "@/lib/stock";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "export-invoices");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const exportInvoice = await loadExport((await params).id);
  if (!exportInvoice) return NextResponse.json({ error: "Export invoice not found" }, { status: 404 });
  return NextResponse.json({ success: true, exportInvoice });
}

export async function PUT(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "export-invoices", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id } = await params;
    const existing = await prisma.exportInvoice.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Export invoice not found" }, { status: 404 });
    const { header, items } = exportPayload(await request.json());
    if (!header.consigneeName) return NextResponse.json({ error: "Consignee name is required" }, { status: 400 });
    if (!items.length) return NextResponse.json({ error: "Add at least one product with net quantity" }, { status: 400 });
    const updated = await prisma.$transaction(async (tx) => {
      await tx.exportInvoiceItem.deleteMany({ where: { exportInvoiceId: id } });
      const e = await tx.exportInvoice.update({ where: { id }, data: { ...header, items: { create: items } } });
      await postExportStock(tx, id, user.id);
      return e;
    });
    await createAuditLog({ entityType: "EXPORT_INVOICE", entityId: id, action: "UPDATE", performedByUserId: user.id, userEmail: user.email, details: { invoiceNumber: updated.invoiceNumber } });
    return NextResponse.json({ success: true, exportInvoice: updated });
  } catch (error) {
    console.error("Export invoice PUT error:", error);
    return NextResponse.json({ error: "Failed to update export invoice" }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "export-invoices", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const existing = await prisma.exportInvoice.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Export invoice not found" }, { status: 404 });
  await prisma.$transaction(async (tx) => {
    await reverseStock(tx, "EXPORT_INVOICE", id);
    await tx.exportInvoice.delete({ where: { id } });
  });
  await createAuditLog({ entityType: "EXPORT_INVOICE", entityId: id, action: "DELETE", performedByUserId: user.id, userEmail: user.email, details: { invoiceNumber: existing.invoiceNumber } });
  return NextResponse.json({ success: true });
}
