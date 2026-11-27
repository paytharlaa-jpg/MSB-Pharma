import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authUser = await requireModule(request, "suppliers");
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id } = await params;
    const supplier = await prisma.supplier.findUnique({
      where: { id },
      include: {
        purchaseOrders: { take: 5, orderBy: { createdAt: "desc" } },
        goodsReceiptNotes: { take: 5, orderBy: { createdAt: "desc" } },
        batches: { take: 5, orderBy: { createdAt: "desc" } },
        _count: {
          select: { purchaseOrders: true, goodsReceiptNotes: true, batches: true },
        },
      },
    });

    if (!supplier) {
      return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, supplier });
  } catch (error: unknown) {
    console.error("Supplier GET by ID error:", error);
    return NextResponse.json({ error: "Failed to fetch supplier" }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireModule(request, "suppliers", { write: true });
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();

    const existing = await prisma.supplier.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    }

    // Toggle block / unblock
    if (body.toggleBlock !== undefined) {
      const willBlock = Boolean(body.toggleBlock);
      const reason = body.blockReason?.trim() || (willBlock ? "Blocked by Administrator" : null);

      const updated = await prisma.supplier.update({
        where: { id },
        data: {
          isBlocked: willBlock,
          blockReason: willBlock ? reason : null,
        },
      });

      await createAuditLog({
        entityType: "SUPPLIER",
        entityId: id,
        action: willBlock ? "BLOCK_SUPPLIER" : "UNBLOCK_SUPPLIER",
        performedByUserId: user.id,
        userEmail: user.email,
        details: { supplierName: updated.name, isBlocked: willBlock, reason },
      });

      return NextResponse.json({
        success: true,
        message: willBlock ? "Supplier blocked successfully" : "Supplier unblocked successfully",
        supplier: updated,
      });
    }

    // Standard fields update
    const { name, contactPerson, email, phone, address, gstin, pan, notes, city, state, country, drugLicenceNo } = body;
    const updated = await prisma.supplier.update({
      where: { id },
      data: {
        name: name !== undefined ? name.trim() : existing.name,
        contactPerson: contactPerson !== undefined ? (contactPerson?.trim() || null) : existing.contactPerson,
        email: email !== undefined ? (email?.trim() || null) : existing.email,
        phone: phone !== undefined ? (phone?.trim() || null) : existing.phone,
        address: address !== undefined ? (address?.trim() || null) : existing.address,
        gstin: gstin !== undefined ? (gstin?.trim() || null) : existing.gstin,
        pan: pan !== undefined ? (pan?.trim() || null) : existing.pan,
        notes: notes !== undefined ? (notes?.trim() || null) : existing.notes,
        city: city !== undefined ? (city?.trim() || null) : existing.city,
        state: state !== undefined ? (state?.trim() || null) : existing.state,
        country: country !== undefined ? (country?.trim() || "India") : existing.country,
        drugLicenceNo: drugLicenceNo !== undefined ? (drugLicenceNo?.trim() || null) : existing.drugLicenceNo,
      },
    });

    await createAuditLog({
      entityType: "SUPPLIER",
      entityId: updated.id,
      action: "UPDATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { name: updated.name, gstin: updated.gstin },
    });

    return NextResponse.json({ success: true, supplier: updated });
  } catch (error: unknown) {
    console.error("Supplier PUT error:", error);
    return NextResponse.json({ error: "Failed to update supplier" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireModule(request, "suppliers", { write: true });
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const existing = await prisma.supplier.findUnique({
      where: { id },
      include: {
        _count: {
          select: { purchaseOrders: true, goodsReceiptNotes: true, batches: true },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    }

    const hasDependencies =
      existing._count.purchaseOrders > 0 ||
      existing._count.goodsReceiptNotes > 0 ||
      existing._count.batches > 0;

    if (hasDependencies) {
      const blocked = await prisma.supplier.update({
        where: { id },
        data: {
          isBlocked: true,
          blockReason: "Archived with linked historical purchase orders or material batches",
        },
      });

      await createAuditLog({
        entityType: "SUPPLIER",
        entityId: id,
        action: "BLOCK_SUPPLIER",
        performedByUserId: user.id,
        userEmail: user.email,
        details: { action: "ARCHIVED_BLOCKED", reason: "Has linked records" },
      });

      return NextResponse.json({
        success: true,
        message: "Supplier has linked records; safely archived and blocked instead of hard deletion.",
        supplier: blocked,
      });
    }

    await prisma.supplier.delete({ where: { id } });

    await createAuditLog({
      entityType: "SUPPLIER",
      entityId: id,
      action: "DELETE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { name: existing.name },
    });

    return NextResponse.json({ success: true, message: "Supplier deleted successfully" });
  } catch (error: unknown) {
    console.error("Supplier DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete supplier" }, { status: 500 });
  }
}
