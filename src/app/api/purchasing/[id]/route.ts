import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: true,
        createdBy: { select: { id: true, name: true, email: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true, unitOfMeasurement: true, grade: true } },
          },
        },
        goodsReceiptNotes: true,
      },
    });

    if (!po) {
      return NextResponse.json({ error: "Purchase Order not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, purchaseOrder: po });
  } catch (error: unknown) {
    console.error("PO GET by ID error:", error);
    return NextResponse.json({ error: "Failed to fetch purchase order" }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const { status, supplierId, orderDate, expectedDeliveryDate, paymentTerms, notes, items } = body;

    const existing = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Purchase Order not found" }, { status: 404 });
    }

    // Status-only quick update
    if (status && Object.keys(body).length === 1) {
      const updated = await prisma.purchaseOrder.update({
        where: { id },
        data: { status },
      });

      await createAuditLog({
        entityType: "PO",
        entityId: id,
        action: "STATUS_CHANGE",
        performedByUserId: user.id,
        userEmail: user.email,
        details: { oldStatus: existing.status, newStatus: status, poNumber: existing.poNumber },
      });

      return NextResponse.json({ success: true, purchaseOrder: updated });
    }

    // Full PO editing
    let totalAmount = existing.totalAmount;
    if (items && Array.isArray(items) && items.length > 0) {
      await prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });

      totalAmount = 0;
      const newItems = items.map((item: any) => {
        const qty = Number(item.quantity) || 1;
        const price = Number(item.unitPrice) || 0;
        const lineTotal = qty * price;
        totalAmount += lineTotal;

        return {
          purchaseOrderId: id,
          productId: item.productId,
          quantity: qty,
          unit: item.unit || "KG",
          unitPrice: price,
          lineTotal,
        };
      });

      await prisma.purchaseOrderItem.createMany({ data: newItems });
    }

    const updated = await prisma.purchaseOrder.update({
      where: { id },
      data: {
        supplierId: supplierId || existing.supplierId,
        orderDate: orderDate ? new Date(orderDate) : existing.orderDate,
        expectedDeliveryDate:
          expectedDeliveryDate !== undefined
            ? (expectedDeliveryDate ? new Date(expectedDeliveryDate) : null)
            : existing.expectedDeliveryDate,
        paymentTerms: paymentTerms !== undefined ? paymentTerms : existing.paymentTerms,
        notes: notes !== undefined ? notes : existing.notes,
        status: status || existing.status,
        totalAmount,
      },
      include: {
        supplier: true,
        items: { include: { product: true } },
      },
    });

    await createAuditLog({
      entityType: "PO",
      entityId: id,
      action: "UPDATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { poNumber: updated.poNumber, totalAmount: updated.totalAmount },
    });

    return NextResponse.json({ success: true, purchaseOrder: updated });
  } catch (error: unknown) {
    console.error("PO PUT error:", error);
    return NextResponse.json({ error: "Failed to update purchase order" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const existing = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { goodsReceiptNotes: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Purchase Order not found" }, { status: 404 });
    }

    if (existing.goodsReceiptNotes && existing.goodsReceiptNotes.length > 0) {
      return NextResponse.json(
        { error: "Cannot delete PO with linked Goods Receipt Notes (GRN). Cancel the PO instead." },
        { status: 400 }
      );
    }

    await prisma.purchaseOrder.delete({ where: { id } });

    await createAuditLog({
      entityType: "PO",
      entityId: id,
      action: "DELETE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { poNumber: existing.poNumber },
    });

    return NextResponse.json({ success: true, message: "Purchase Order deleted" });
  } catch (error: unknown) {
    console.error("PO DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete purchase order" }, { status: 500 });
  }
}
