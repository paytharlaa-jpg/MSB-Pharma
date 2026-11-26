import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { generateQuotationPdf } from "@/lib/quotation-pdf";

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
    const quotation = await prisma.quotation.findUnique({
      where: { id },
      include: {
        customer: true,
        items: {
          include: {
            product: { select: { name: true, sku: true, grade: true } },
          },
        },
      },
    });

    if (!quotation) {
      return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
    }

    const doc = generateQuotationPdf({
      quotationNumber: quotation.quotationNumber,
      quotationDate: quotation.quotationDate,
      validUntilDate: quotation.validUntilDate,
      customerName: quotation.customer.name,
      customerContactPerson: quotation.customer.contactPerson,
      customerAddress: quotation.customer.address,
      customerPhone: quotation.customer.phone,
      customerEmail: quotation.customer.email,
      customerGstin: quotation.customer.gstin,
      subtotal: quotation.subtotal,
      taxRate: quotation.taxRate,
      taxAmount: quotation.taxAmount,
      grandTotal: quotation.grandTotal,
      terms: quotation.terms,
      items: quotation.items.map((it) => ({
        productName: it.product.name,
        description: it.description,
        grade: it.product.grade,
        quantity: it.quantity,
        unit: it.unit,
        unitPrice: it.unitPrice,
        lineTotal: it.lineTotal,
      })),
    });

    const inline = new URL(request.url).searchParams.get("view") === "1";
    const filename = `${quotation.quotationNumber.replace(/\//g, "-")}.pdf`;

    return new NextResponse(new Uint8Array(doc.output("arraybuffer")), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
      },
    });
  } catch (error: unknown) {
    console.error("Quotation PDF error:", error);
    return NextResponse.json({ error: "Failed to generate Quotation PDF" }, { status: 500 });
  }
}
