import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        batches: {
          include: { supplier: true },
          orderBy: { createdAt: "desc" },
        },
        _count: {
          select: {
            batches: true,
            poItems: true,
            grnItems: true,
            quotationItems: true,
            invoiceItems: true,
            challanItems: true,
          },
        },
      },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, product });
  } catch (error: unknown) {
    console.error("Product GET by ID error:", error);
    return NextResponse.json({ error: "Failed to fetch product" }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireModule(request, "products", { write: true });
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const {
      sku,
      name,
      categoryId,
      grade,
      therapeuticCategory,
      subCategory,
      strength,
      casNumber,
      ihDmf,
      description,
      unitOfMeasurement,
      minimumStock,
      isApprovedForPublic,
      isActive,
    } = body;

    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Check SKU conflict if changed
    if (sku && sku.trim() !== existing.sku) {
      const conflict = await prisma.product.findUnique({ where: { sku: sku.trim() } });
      if (conflict) {
        return NextResponse.json({ error: `SKU "${sku}" is already in use by another product` }, { status: 400 });
      }
    }

    const updated = await prisma.product.update({
      where: { id },
      data: {
        sku: sku?.trim() || existing.sku,
        name: name !== undefined ? name.trim() : existing.name,
        categoryId: categoryId || existing.categoryId,
        grade: grade !== undefined ? (grade?.trim() || null) : existing.grade,
        subCategory: subCategory !== undefined ? (subCategory?.trim() || null) : existing.subCategory,
        strength: strength !== undefined ? (strength?.trim() || null) : existing.strength,
        therapeuticCategory:
          therapeuticCategory !== undefined
            ? (therapeuticCategory?.trim() || null)
            : existing.therapeuticCategory,
        casNumber: casNumber !== undefined ? (casNumber?.trim() || null) : existing.casNumber,
        ihDmf: ihDmf !== undefined ? (ihDmf?.trim() || null) : existing.ihDmf,
        description: description !== undefined ? (description?.trim() || null) : existing.description,
        unitOfMeasurement: unitOfMeasurement !== undefined ? unitOfMeasurement.trim() : existing.unitOfMeasurement,
        minimumStock: minimumStock !== undefined ? Number(minimumStock) : existing.minimumStock,
        isApprovedForPublic:
          isApprovedForPublic !== undefined ? Boolean(isApprovedForPublic) : existing.isApprovedForPublic,
        isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
      },
      include: { category: true },
    });

    await createAuditLog({
      entityType: "PRODUCT",
      entityId: updated.id,
      action: "UPDATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { name: updated.name, sku: updated.sku },
    });

    return NextResponse.json({ success: true, product: updated });
  } catch (error: unknown) {
    console.error("Product PUT error:", error);
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireModule(request, "products", { write: true });
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const existing = await prisma.product.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            batches: true,
            poItems: true,
            grnItems: true,
            quotationItems: true,
            invoiceItems: true,
            challanItems: true,
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const totalUsage =
      existing._count.batches +
      existing._count.poItems +
      existing._count.grnItems +
      existing._count.quotationItems +
      existing._count.invoiceItems +
      existing._count.challanItems;

    if (totalUsage > 0) {
      // Soft-delete by setting isActive to false
      const deactivated = await prisma.product.update({
        where: { id },
        data: { isActive: false, isApprovedForPublic: false },
      });

      await createAuditLog({
        entityType: "PRODUCT",
        entityId: id,
        action: "STATUS_CHANGE",
        performedByUserId: user.id,
        userEmail: user.email,
        details: { action: "DEACTIVATED", reason: "Product in use, archived safely" },
      });

      return NextResponse.json({
        success: true,
        message: "Product is referenced in existing records; safely archived (deactivated).",
        product: deactivated,
      });
    }

    await prisma.product.delete({ where: { id } });

    await createAuditLog({
      entityType: "PRODUCT",
      entityId: id,
      action: "DELETE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { name: existing.name, sku: existing.sku },
    });

    return NextResponse.json({ success: true, message: "Product permanently deleted" });
  } catch (error: unknown) {
    console.error("Product DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete product" }, { status: 500 });
  }
}
