import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { generateDocumentNumber } from "@/lib/document-number";
import { createAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    const where: any = {};
    if (status && status !== "ALL") {
      where.status = status;
    }

    const challans = await prisma.deliveryChallan.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true, gstin: true, address: true } },
        invoice: { select: { id: true, invoiceNumber: true, grandTotal: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        items: {
          orderBy: { id: "asc" },
          include: {
            product: { select: { id: true, name: true, sku: true, unitOfMeasurement: true } },
            batch: { select: { id: true, batchNumber: true, expiryDate: true, storageLocation: true } },
          },
        },
      },
    });

    return NextResponse.json({ success: true, challans });
  } catch (error: unknown) {
    console.error("Delivery Challans GET error:", error);
    return NextResponse.json({ error: "Failed to fetch delivery challans" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const {
      customerId,
      invoiceId,
      deliveryDate,
      deliveryAddress,
      dispatchDetails,
      vehicleNumber,
      driverName,
      driverPhone,
      transporterName,
      lrNumber,
      notes,
      items,
    } = body;

    if (!customerId) {
      return NextResponse.json({ error: "Customer is required" }, { status: 400 });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "At least one item is required" }, { status: 400 });
    }

    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    if (invoiceId) {
      const inv = await prisma.invoice.findUnique({ where: { id: invoiceId }, select: { customerId: true, invoiceNumber: true } });
      if (!inv) return NextResponse.json({ error: "Selected invoice not found" }, { status: 404 });
      if (inv.customerId && inv.customerId !== customerId) {
        return NextResponse.json({ error: `Invoice ${inv.invoiceNumber} belongs to a different customer` }, { status: 400 });
      }
    }

    const challanNumber = await generateDocumentNumber("DC");

    const challanItemsData = items.map((item: any) => ({
      productId: item.productId || null,
      description: typeof item.description === "string" ? item.description.trim() : "",
      batchId: item.batchId || null,
      quantity: Number(item.quantity) || 1,
      unit: item.unit || "KG",
    }));

    const challan = await prisma.deliveryChallan.create({
      data: {
        challanNumber,
        customerId,
        invoiceId: invoiceId || null,
        deliveryDate: deliveryDate ? new Date(deliveryDate) : new Date(),
        deliveryAddress: deliveryAddress?.trim() || customer.address,
        dispatchDetails: dispatchDetails?.trim() || "Surface Transport",
        vehicleNumber: vehicleNumber?.trim() || null,
        driverName: driverName?.trim() || null,
        driverPhone: driverPhone?.trim() || null,
        transporterName: transporterName?.trim() || null,
        lrNumber: lrNumber?.trim() || null,
        status: "DISPATCHED",
        notes: notes?.trim() || null,
        createdByUserId: user.id,
        items: {
          create: challanItemsData,
        },
      },
      include: {
        customer: true,
        items: { orderBy: { id: "asc" }, include: { product: true, batch: true } },
      },
    });

    await createAuditLog({
      entityType: "CHALLAN",
      entityId: challan.id,
      action: "CREATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: {
        challanNumber: challan.challanNumber,
        customer: customer.name,
        vehicleNumber: challan.vehicleNumber,
        driverName: challan.driverName,
      },
    });

    return NextResponse.json({ success: true, challan });
  } catch (error: unknown) {
    console.error("Delivery Challan POST error:", error);
    return NextResponse.json({ error: "Failed to create delivery challan" }, { status: 500 });
  }
}
