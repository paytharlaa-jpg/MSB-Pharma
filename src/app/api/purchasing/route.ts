import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { generateDocumentNumber } from "@/lib/document-number";
import { createAuditLog } from "@/lib/audit";
import { poPayload, poGrnMatch, PO_INCLUDE } from "@/lib/po-data";

export async function GET(request: Request) {
  const user = await requireModule(request, "purchasing");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const q = searchParams.get("q")?.trim();
    const where: Record<string, unknown> = {};
    if (status && status !== "ALL") where.status = status;
    if (q) where.OR = [{ poNumber: { contains: q, mode: "insensitive" } }, { supplier: { name: { contains: q, mode: "insensitive" } } }, { supplierQuotationRef: { contains: q, mode: "insensitive" } }];
    const rows = await prisma.purchaseOrder.findMany({ where, orderBy: { createdAt: "desc" }, include: PO_INCLUDE });
    const purchaseOrders = rows.map((po) => ({ ...po, grnMatch: poGrnMatch(po), dueAmount: Math.max(po.totalAmount - po.paidAmount, 0) }));
    return NextResponse.json({ success: true, purchaseOrders });
  } catch (error) {
    console.error("Purchasing GET error:", error);
    return NextResponse.json({ error: "Failed to fetch purchase orders" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await requireModule(request, "purchasing", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await request.json();
    if (!body.supplierId) return NextResponse.json({ error: "Supplier is required" }, { status: 400 });
    const supplier = await prisma.supplier.findUnique({ where: { id: String(body.supplierId) } });
    if (!supplier) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    if (supplier.isBlocked) return NextResponse.json({ error: `Supplier "${supplier.name}" is blocked: ${supplier.blockReason || "contact the admin"}` }, { status: 400 });
    const { header, items } = await poPayload(body);
    if (!items.length) return NextResponse.json({ error: "Add at least one material with a quantity" }, { status: 400 });
    const po = await prisma.$transaction(async (tx) => {
      const poNumber = await generateDocumentNumber("PO", tx);
      return tx.purchaseOrder.create({
        data: {
          ...header,
          poNumber,
          supplierId: supplier.id,
          status: body.status === "DRAFT" ? "DRAFT" : "ISSUED",
          createdByUserId: user.id,
          items: { create: items },
        },
      });
    });
    await createAuditLog({
      entityType: "PURCHASE_ORDER",
      entityId: po.id,
      action: "CREATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { poNumber: po.poNumber, supplier: supplier.name, total: po.totalAmount },
    });
    return NextResponse.json({ success: true, purchaseOrder: po });
  } catch (error) {
    console.error("PO POST error:", error);
    return NextResponse.json({ error: "Failed to create purchase order" }, { status: 500 });
  }
}
