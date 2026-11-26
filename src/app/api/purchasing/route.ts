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

    const purchaseOrders = await prisma.purchaseOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        supplier: { select: { id: true, name: true, phone: true, email: true, gstin: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true, unitOfMeasurement: true } },
          },
        },
        goodsReceiptNotes: {
          select: { id: true, grnNumber: true, status: true, receiptDate: true },
        },
      },
    });

    return NextResponse.json({ success: true, purchaseOrders });
  } catch (error: unknown) {
    console.error("Purchasing GET error:", error);
    return NextResponse.json({ error: "Failed to fetch purchase orders" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { supplierId, orderDate, expectedDeliveryDate, paymentTerms, notes, items } = body;

    if (!supplierId) {
      return NextResponse.json({ error: "Supplier is required" }, { status: 400 });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "At least one item is required" }, { status: 400 });
    }

    // Check if supplier is blocked
    const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!supplier) {
      return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    }
    if (supplier.isBlocked) {
      return NextResponse.json(
        { error: `Supplier "${supplier.name}" is currently blocked: ${supplier.blockReason || "Contact Admin"}` },
        { status: 400 }
      );
    }

    const poNumber = await generateDocumentNumber("PO");

    let totalAmount = 0;
    const poItemsData = items.map((item: any) => {
      const qty = Number(item.quantity) || 1;
      const price = Number(item.unitPrice) || 0;
      const lineTotal = qty * price;
      totalAmount += lineTotal;

      return {
        productId: item.productId,
        quantity: qty,
        unit: item.unit || "KG",
        unitPrice: price,
        lineTotal,
      };
    });

    const po = await prisma.purchaseOrder.create({
      data: {
        poNumber,
        supplierId,
        orderDate: orderDate ? new Date(orderDate) : new Date(),
        expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate) : null,
        paymentTerms: paymentTerms?.trim() || "30 Days from receipt",
        notes: notes?.trim() || null,
        totalAmount,
        status: "DRAFT",
        createdByUserId: user.id,
        items: {
          create: poItemsData,
        },
      },
      include: {
        supplier: true,
        items: { include: { product: true } },
      },
    });

    await createAuditLog({
      entityType: "PO",
      entityId: po.id,
      action: "CREATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { poNumber: po.poNumber, supplier: supplier.name, totalAmount: po.totalAmount },
    });

    return NextResponse.json({ success: true, purchaseOrder: po });
  } catch (error: unknown) {
    console.error("Purchasing POST error:", error);
    return NextResponse.json({ error: "Failed to create purchase order" }, { status: 500 });
  }
}
