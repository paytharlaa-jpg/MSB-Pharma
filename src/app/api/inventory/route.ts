import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 1. All products with their batches and stock status
    const products = await prisma.product.findMany({
      where: { isActive: true },
      include: {
        category: true,
        batches: {
          include: { supplier: true },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { name: "asc" },
    });

    const stockSummary = products.map((prod) => {
      const totalStock = prod.batches.reduce((sum, b) => sum + (b.currentQuantity || 0), 0);
      // Only products with a minimum stock set can be "low" (otherwise every unstocked product alerts)
      const isLowStock = prod.minimumStock > 0 && totalStock <= prod.minimumStock;
      const isOutOfStock = totalStock === 0;

      return {
        id: prod.id,
        sku: prod.sku,
        name: prod.name,
        category: prod.category.name,
        unit: prod.unitOfMeasurement,
        minimumStock: prod.minimumStock,
        totalStock,
        isLowStock,
        isOutOfStock,
        batchesCount: prod.batches.length,
        batches: prod.batches,
      };
    });

    // 2. All batches
    const batches = await prisma.productBatch.findMany({
      include: {
        product: { select: { id: true, name: true, sku: true, unitOfMeasurement: true } },
        supplier: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    // 3. Recent stock adjustments
    const adjustments = await prisma.stockAdjustment.findMany({
      take: 25,
      orderBy: { createdAt: "desc" },
      include: {
        product: { select: { id: true, name: true, sku: true } },
        batch: { select: { id: true, batchNumber: true } },
        performedBy: { select: { id: true, name: true, email: true } },
      },
    });

    // 4. Low stock reorder alerts
    const lowStockAlerts = stockSummary.filter((p) => p.isLowStock);

    return NextResponse.json({
      success: true,
      stockSummary,
      batches,
      adjustments,
      lowStockAlerts,
    });
  } catch (error: unknown) {
    console.error("Inventory GET error:", error);
    return NextResponse.json({ error: "Failed to fetch inventory records" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { actionType } = body;

    // Action 1: Create a new batch
    if (actionType === "CREATE_BATCH") {
      const {
        productId,
        batchNumber,
        mfgDate,
        expiryDate,
        initialQuantity,
        storageLocation,
        supplierId,
        notes,
      } = body;

      if (!productId || !batchNumber) {
        return NextResponse.json({ error: "Product ID and Batch Number are required" }, { status: 400 });
      }

      const existingBatch = await prisma.productBatch.findUnique({
        where: {
          productId_batchNumber: { productId, batchNumber: batchNumber.trim() },
        },
      });

      if (existingBatch) {
        return NextResponse.json({ error: `Batch "${batchNumber}" already exists for this product` }, { status: 400 });
      }

      const qty = Number(initialQuantity) || 0;
      const batch = await prisma.productBatch.create({
        data: {
          productId,
          batchNumber: batchNumber.trim(),
          mfgDate: mfgDate ? new Date(mfgDate) : null,
          expiryDate: expiryDate ? new Date(expiryDate) : null,
          currentQuantity: qty,
          storageLocation: storageLocation?.trim() || "Main Warehouse - Kukatpally",
          supplierId: supplierId || null,
          notes: notes?.trim() || null,
        },
      });

      if (qty > 0) {
        await prisma.stockAdjustment.create({
          data: {
            batchId: batch.id,
            productId,
            type: "OPENING_BALANCE",
            quantityChange: qty,
            quantityBefore: 0,
            quantityAfter: qty,
            reason: "Initial batch opening balance",
            performedByUserId: user.id,
          },
        });
      }

      await createAuditLog({
        entityType: "BATCH",
        entityId: batch.id,
        action: "CREATE",
        performedByUserId: user.id,
        userEmail: user.email,
        details: { batchNumber: batch.batchNumber, currentQuantity: batch.currentQuantity },
      });

      return NextResponse.json({ success: true, batch });
    }

    // Action 2: Manual Stock Adjustment
    const { batchId, type, quantityChange, reason, documentRef } = body;

    if (!batchId || !type || quantityChange === undefined || !reason) {
      return NextResponse.json(
        { error: "Batch ID, adjustment type, quantity change, and reason are required" },
        { status: 400 }
      );
    }

    const batch = await prisma.productBatch.findUnique({
      where: { id: batchId },
      include: { product: true },
    });

    if (!batch) {
      return NextResponse.json({ error: "Batch not found" }, { status: 404 });
    }

    const change = Number(quantityChange);
    const before = batch.currentQuantity;
    let after = before;

    if (type === "INCREASE") {
      after = before + Math.abs(change);
    } else if (type === "DECREASE") {
      after = Math.max(0, before - Math.abs(change));
    } else if (type === "RECONCILIATION") {
      after = Math.max(0, change);
    } else {
      after = before + change;
    }

    // Update batch in transaction
    const [updatedBatch, adjustment] = await prisma.$transaction([
      prisma.productBatch.update({
        where: { id: batchId },
        data: { currentQuantity: after },
      }),
      prisma.stockAdjustment.create({
        data: {
          batchId,
          productId: batch.productId,
          type,
          quantityChange: after - before,
          quantityBefore: before,
          quantityAfter: after,
          reason: reason.trim(),
          documentRef: documentRef?.trim() || null,
          performedByUserId: user.id,
        },
      }),
    ]);

    await createAuditLog({
      entityType: "STOCK",
      entityId: batchId,
      action: "STOCK_ADJUST",
      performedByUserId: user.id,
      userEmail: user.email,
      details: {
        product: batch.product.name,
        batchNumber: batch.batchNumber,
        before,
        after,
        reason,
      },
    });

    return NextResponse.json({ success: true, batch: updatedBatch, adjustment });
  } catch (error: unknown) {
    console.error("Inventory POST error:", error);
    return NextResponse.json({ error: "Failed to process stock adjustment" }, { status: 500 });
  }
}
