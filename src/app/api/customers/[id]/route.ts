import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authUser = await requireModule(request, "customers");
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id } = await params;
    const customer = await prisma.customer.findUnique({
      where: { id },
      include: {
        quotations: { take: 5, orderBy: { createdAt: "desc" } },
        invoices: { take: 5, orderBy: { createdAt: "desc" } },
        deliveryChallans: { take: 5, orderBy: { createdAt: "desc" } },
        _count: {
          select: { quotations: true, invoices: true, deliveryChallans: true },
        },
      },
    });

    if (!customer) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, customer });
  } catch (error: unknown) {
    console.error("Customer GET by ID error:", error);
    return NextResponse.json({ error: "Failed to fetch customer" }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireModule(request, "customers", { write: true });
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();

    const existing = await prisma.customer.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    // Check if toggling block / unblock
    if (body.toggleBlock !== undefined) {
      const willBlock = Boolean(body.toggleBlock);
      const reason = body.blockReason?.trim() || (willBlock ? "Blocked by Administrator" : null);

      const updated = await prisma.customer.update({
        where: { id },
        data: {
          isBlocked: willBlock,
          blockReason: willBlock ? reason : null,
        },
      });

      await createAuditLog({
        entityType: "CUSTOMER",
        entityId: id,
        action: willBlock ? "BLOCK_CUSTOMER" : "UNBLOCK_CUSTOMER",
        performedByUserId: user.id,
        userEmail: user.email,
        details: { customerName: updated.name, isBlocked: willBlock, reason },
      });

      return NextResponse.json({
        success: true,
        message: willBlock ? "Customer blocked successfully" : "Customer unblocked successfully",
        customer: updated,
      });
    }

    // Standard field update
    const { name, contactPerson, email, phone, address, gstin, pan, notes, city, state, country, salesPerson } = body;
    const updated = await prisma.customer.update({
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
        salesPerson: salesPerson !== undefined ? (salesPerson?.trim() || null) : existing.salesPerson,
      },
    });

    await createAuditLog({
      entityType: "CUSTOMER",
      entityId: updated.id,
      action: "UPDATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { name: updated.name, gstin: updated.gstin },
    });

    return NextResponse.json({ success: true, customer: updated });
  } catch (error: unknown) {
    console.error("Customer PUT error:", error);
    return NextResponse.json({ error: "Failed to update customer" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireModule(request, "customers", { write: true });
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const existing = await prisma.customer.findUnique({
      where: { id },
      include: {
        _count: {
          select: { quotations: true, invoices: true, deliveryChallans: true },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    const hasDependencies =
      existing._count.quotations > 0 ||
      existing._count.invoices > 0 ||
      existing._count.deliveryChallans > 0;

    if (hasDependencies) {
      // Cannot hard-delete customer with transactions; block instead for safety
      const blocked = await prisma.customer.update({
        where: { id },
        data: {
          isBlocked: true,
          blockReason: "Archived with active historical invoice/quotation records",
        },
      });

      await createAuditLog({
        entityType: "CUSTOMER",
        entityId: id,
        action: "BLOCK_CUSTOMER",
        performedByUserId: user.id,
        userEmail: user.email,
        details: { action: "ARCHIVED_BLOCKED", reason: "Has related financial transactions" },
      });

      return NextResponse.json({
        success: true,
        message: "Customer has linked transactions; safely archived and blocked instead of hard deletion.",
        customer: blocked,
      });
    }

    await prisma.customer.delete({ where: { id } });

    await createAuditLog({
      entityType: "CUSTOMER",
      entityId: id,
      action: "DELETE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { name: existing.name },
    });

    return NextResponse.json({ success: true, message: "Customer deleted successfully" });
  } catch (error: unknown) {
    console.error("Customer DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete customer" }, { status: 500 });
  }
}
