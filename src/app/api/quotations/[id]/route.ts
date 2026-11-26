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
    const quotation = await prisma.quotation.findUnique({
      where: { id },
      include: {
        customer: true,
        createdBy: { select: { id: true, name: true, email: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true, unitOfMeasurement: true, grade: true, casNumber: true } },
          },
        },
        invoices: true,
      },
    });

    if (!quotation) {
      return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, quotation });
  } catch (error: unknown) {
    console.error("Quotation GET by ID error:", error);
    return NextResponse.json({ error: "Failed to fetch quotation" }, { status: 500 });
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
    const { status, customerId, validUntilDate, taxRate, notes, terms, items } = body;

    const existing = await prisma.quotation.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
    }

    // Status-only quick update
    if (status && Object.keys(body).length === 1) {
      const updated = await prisma.quotation.update({
        where: { id },
        data: { status },
      });

      await createAuditLog({
        entityType: "QUOTATION",
        entityId: id,
        action: "STATUS_CHANGE",
        performedByUserId: user.id,
        userEmail: user.email,
        details: { oldStatus: existing.status, newStatus: status, quotationNumber: existing.quotationNumber },
      });

      return NextResponse.json({ success: true, quotation: updated });
    }

    // Full quotation editing
    let subtotal = existing.subtotal;
    const rate = taxRate !== undefined ? Number(taxRate) : existing.taxRate;

    if (items && Array.isArray(items) && items.length > 0) {
      await prisma.quotationItem.deleteMany({ where: { quotationId: id } });

      subtotal = 0;
      const newItems = items.map((item: any) => {
        const qty = Number(item.quantity) || 1;
        const price = Number(item.unitPrice) || 0;
        const lineTotal = qty * price;
        subtotal += lineTotal;

        return {
          quotationId: id,
          productId: item.productId,
          description: item.description || null,
          quantity: qty,
          unit: item.unit || "KG",
          unitPrice: price,
          lineTotal,
        };
      });

      await prisma.quotationItem.createMany({ data: newItems });
    }

    const taxAmount = (subtotal * rate) / 100;
    const grandTotal = subtotal + taxAmount;

    const updated = await prisma.quotation.update({
      where: { id },
      data: {
        customerId: customerId || existing.customerId,
        validUntilDate: validUntilDate ? new Date(validUntilDate) : existing.validUntilDate,
        taxRate: rate,
        taxAmount,
        subtotal,
        grandTotal,
        notes: notes !== undefined ? notes : existing.notes,
        terms: terms !== undefined ? terms : existing.terms,
        status: status || existing.status,
      },
      include: {
        customer: true,
        items: { include: { product: true } },
      },
    });

    await createAuditLog({
      entityType: "QUOTATION",
      entityId: id,
      action: "UPDATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { quotationNumber: updated.quotationNumber, grandTotal: updated.grandTotal },
    });

    return NextResponse.json({ success: true, quotation: updated });
  } catch (error: unknown) {
    console.error("Quotation PUT error:", error);
    return NextResponse.json({ error: "Failed to update quotation" }, { status: 500 });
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
    const existing = await prisma.quotation.findUnique({
      where: { id },
      include: { invoices: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
    }

    if (existing.invoices && existing.invoices.length > 0) {
      return NextResponse.json(
        { error: "Cannot delete Quotation that has converted invoices. Mark it as Rejected or Expired instead." },
        { status: 400 }
      );
    }

    await prisma.quotation.delete({ where: { id } });

    await createAuditLog({
      entityType: "QUOTATION",
      entityId: id,
      action: "DELETE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { quotationNumber: existing.quotationNumber },
    });

    return NextResponse.json({ success: true, message: "Quotation deleted successfully" });
  } catch (error: unknown) {
    console.error("Quotation DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete quotation" }, { status: 500 });
  }
}
