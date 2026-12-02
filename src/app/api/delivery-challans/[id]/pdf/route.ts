import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { generateChallanPdf } from "@/lib/challan-pdf";
import { loadCompanyProfile } from "@/lib/invoice-profile-server";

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
    const challan = await prisma.deliveryChallan.findUnique({
      where: { id },
      include: {
        customer: true,
        invoice: { select: { invoiceNumber: true, invoiceDate: true, poReference: true, ewayBillNumber: true, placeOfSupply: true, grandTotal: true } },
        items: {
          orderBy: { id: "asc" },
          include: {
            product: { select: { name: true, sku: true } },
            batch: { select: { batchNumber: true } },
          },
        },
      },
    });

    if (!challan) {
      return NextResponse.json({ error: "Delivery Challan not found" }, { status: 404 });
    }

    const profile = await loadCompanyProfile();
    const doc = generateChallanPdf({
      challanNumber: challan.challanNumber,
      deliveryDate: challan.deliveryDate,
      customerName: challan.customer.name,
      customerAddress: challan.deliveryAddress || challan.customer.address,
      customerPhone: challan.customer.phone,
      customerGstin: challan.customer.gstin,
      vehicleNumber: challan.vehicleNumber,
      driverName: challan.driverName,
      driverPhone: challan.driverPhone,
      transporterName: challan.transporterName,
      lrNumber: challan.lrNumber,
      dispatchDetails: challan.dispatchDetails,
      notes: challan.notes,
      company: {
        name: profile.companyName,
        address: profile.address,
        phone: profile.phone,
        email: profile.email,
        gstin: profile.gstin,
      },
      invoice: challan.invoice
        ? {
            number: challan.invoice.invoiceNumber,
            date: challan.invoice.invoiceDate,
            poReference: challan.invoice.poReference,
            ewayBillNumber: challan.invoice.ewayBillNumber,
            placeOfSupply: challan.invoice.placeOfSupply,
            grandTotal: challan.invoice.grandTotal,
          }
        : null,
      items: challan.items.map((it) => ({
        productName: it.product?.name || it.description || "",
        sku: it.product?.sku || "",
        batchNumber: it.batch?.batchNumber || null,
        quantity: it.quantity,
        unit: it.unit,
      })),
    });

    const inline = new URL(request.url).searchParams.get("view") === "1";
    const filename = `${challan.challanNumber.replace(/\//g, "-")}.pdf`;

    return new NextResponse(new Uint8Array(doc.output("arraybuffer")), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
      },
    });
  } catch (error: unknown) {
    console.error("Challan PDF error:", error);
    return NextResponse.json({ error: "Failed to generate Delivery Challan PDF" }, { status: 500 });
  }
}
