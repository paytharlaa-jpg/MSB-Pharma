import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { generatePoPdf } from "@/lib/po-pdf";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: true,
        items: {
          include: {
            product: { select: { name: true, sku: true, grade: true } },
          },
        },
      },
    });

    if (!po) {
      return NextResponse.json({ error: "Purchase Order not found" }, { status: 404 });
    }

    const doc = generatePoPdf({
      poNumber: po.poNumber,
      orderDate: po.orderDate,
      expectedDeliveryDate: po.expectedDeliveryDate,
      supplierName: po.supplier.name,
      supplierAddress: po.supplier.address,
      supplierPhone: po.supplier.phone,
      supplierEmail: po.supplier.email,
      supplierGstin: po.supplier.gstin,
      paymentTerms: po.paymentTerms,
      notes: po.notes,
      totalAmount: po.totalAmount,
      items: po.items.map((it) => ({
        productName: it.product.name,
        sku: it.product.sku,
        grade: it.product.grade,
        quantity: it.quantity,
        unit: it.unit,
        unitPrice: it.unitPrice,
        lineTotal: it.lineTotal,
      })),
    });

    const inline = new URL(request.url).searchParams.get("view") === "1";
    const filename = `${po.poNumber.replace(/\//g, "-")}.pdf`;

    return new NextResponse(new Uint8Array(doc.output("arraybuffer")), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
      },
    });
  } catch (error: unknown) {
    console.error("PO PDF error:", error);
    return NextResponse.json({ error: "Failed to generate Purchase Order PDF" }, { status: 500 });
  }
}
