import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { generateDocumentNumber } from "@/lib/document-number";
import { createAuditLog } from "@/lib/audit";
import { returnPayload, RETURN_INCLUDE } from "@/lib/export-data";
import { postReturnStock } from "@/lib/doc-stock";

export async function GET(request: Request) {
  const user = await requireModule(request, "sales-returns");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sp = new URL(request.url).searchParams;
  // ?fromInvoice=<id>: customer + lines of a tax invoice to pre-fill a return
  const fromInvoice = sp.get("fromInvoice");
  if (fromInvoice) {
    const inv = await prisma.invoice.findUnique({ where: { id: fromInvoice }, include: { items: { orderBy: { id: "asc" } } } });
    if (!inv) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    return NextResponse.json({
      success: true,
      draft: {
        invoiceId: inv.id,
        originalInvoiceRef: `${inv.invoiceNumber} / ${inv.invoiceDate.toLocaleDateString("en-GB").replace(/\//g, "-")}`,
        customerName: inv.customerName,
        customerAddress: inv.customerAddress || "",
        customerGstin: inv.customerGstin || "",
        customerContact: [inv.customerPhone, inv.customerEmail].filter(Boolean).join(" / "),
        customerPoRef: inv.poReference || "",
        placeOfSupply: inv.placeOfSupply,
        items: inv.items.map((i) => ({ productId: i.productId, description: i.description || "", hsnCode: i.hsnCode || "", batchNumber: i.batchNumber || "", quantity: i.quantity, unit: i.unit, rate: i.unitPrice, gstRate: i.gstRate, condition: "GOOD" })),
      },
    });
  }
  const q = sp.get("q")?.trim();
  const salesReturns = await prisma.salesReturn.findMany({
    where: q ? { OR: [{ returnNumber: { contains: q, mode: "insensitive" } }, { customerName: { contains: q, mode: "insensitive" } }, { originalInvoiceRef: { contains: q, mode: "insensitive" } }] } : {},
    orderBy: { createdAt: "desc" },
    include: RETURN_INCLUDE,
  });
  return NextResponse.json({ success: true, salesReturns });
}

export async function POST(request: Request) {
  const user = await requireModule(request, "sales-returns", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { header, items } = returnPayload(await request.json());
    if (!header.customerName) return NextResponse.json({ error: "Customer name is required" }, { status: 400 });
    if (!items.length) return NextResponse.json({ error: "Add at least one returned product with quantity" }, { status: 400 });
    const created = await prisma.$transaction(async (tx) => {
      const returnNumber = await generateDocumentNumber("SR", tx);
      const r = await tx.salesReturn.create({ data: { ...header, returnNumber, createdByUserId: user.id, items: { create: items } } });
      await postReturnStock(tx, r.id, user.id);
      return r;
    });
    await createAuditLog({ entityType: "SALES_RETURN", entityId: created.id, action: "CREATE", performedByUserId: user.id, userEmail: user.email, details: { returnNumber: created.returnNumber, customer: created.customerName, total: created.totalAmount } });
    return NextResponse.json({ success: true, salesReturn: created });
  } catch (error) {
    console.error("Sales return POST error:", error);
    return NextResponse.json({ error: "Failed to create sales return" }, { status: 500 });
  }
}
