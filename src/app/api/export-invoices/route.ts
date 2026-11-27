import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { generateDocumentNumber } from "@/lib/document-number";
import { createAuditLog } from "@/lib/audit";
import { exportPayload, EXPORT_INCLUDE } from "@/lib/export-data";
import { postExportStock } from "@/lib/doc-stock";

export async function GET(request: Request) {
  const user = await requireModule(request, "export-invoices");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = new URL(request.url).searchParams.get("q")?.trim();
  const exportInvoices = await prisma.exportInvoice.findMany({
    where: q ? { OR: [{ invoiceNumber: { contains: q, mode: "insensitive" } }, { packingListNumber: { contains: q, mode: "insensitive" } }, { consigneeName: { contains: q, mode: "insensitive" } }, { buyerOrderRef: { contains: q, mode: "insensitive" } }] } : {},
    orderBy: { createdAt: "desc" },
    include: EXPORT_INCLUDE,
  });
  return NextResponse.json({ success: true, exportInvoices });
}

export async function POST(request: Request) {
  const user = await requireModule(request, "export-invoices", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { header, items } = exportPayload(await request.json());
    if (!header.consigneeName) return NextResponse.json({ error: "Consignee name is required" }, { status: 400 });
    if (!items.length) return NextResponse.json({ error: "Add at least one product with net quantity" }, { status: 400 });
    const created = await prisma.$transaction(async (tx) => {
      const invoiceNumber = await generateDocumentNumber("EXP", tx);
      const packingListNumber = await generateDocumentNumber("PL", tx);
      const e = await tx.exportInvoice.create({ data: { ...header, invoiceNumber, packingListNumber, createdByUserId: user.id, items: { create: items } } });
      await postExportStock(tx, e.id, user.id);
      return e;
    });
    await createAuditLog({
      entityType: "EXPORT_INVOICE",
      entityId: created.id,
      action: "CREATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { invoiceNumber: created.invoiceNumber, packingList: created.packingListNumber, consignee: created.consigneeName, total: `${created.currency} ${created.totalValue}` },
    });
    return NextResponse.json({ success: true, exportInvoice: created });
  } catch (error) {
    console.error("Export invoice POST error:", error);
    return NextResponse.json({ error: "Failed to create export invoice" }, { status: 500 });
  }
}
