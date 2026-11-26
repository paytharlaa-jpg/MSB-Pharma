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

    const quotations = await prisma.quotation.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true, gstin: true, isBlocked: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true, unitOfMeasurement: true, grade: true } },
          },
        },
        invoices: {
          select: { id: true, invoiceNumber: true, status: true, grandTotal: true },
        },
      },
    });

    return NextResponse.json({ success: true, quotations });
  } catch (error: unknown) {
    console.error("Quotations GET error:", error);
    return NextResponse.json({ error: "Failed to fetch quotations" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { customerId, validDays, taxRate, notes, terms, items } = body;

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
    if (customer.isBlocked) {
      return NextResponse.json(
        { error: `Customer "${customer.name}" is currently blocked: ${customer.blockReason || "Contact Admin"}` },
        { status: 400 }
      );
    }

    const quotationNumber = await generateDocumentNumber("QTN");
    const validUntilDate = new Date();
    validUntilDate.setDate(validUntilDate.getDate() + (Number(validDays) || 15));

    let subtotal = 0;
    const qtnItemsData = items.map((item: any) => {
      const qty = Number(item.quantity) || 1;
      const price = Number(item.unitPrice) || 0;
      const lineTotal = qty * price;
      subtotal += lineTotal;

      return {
        productId: item.productId,
        description: item.description || null,
        quantity: qty,
        unit: item.unit || "KG",
        unitPrice: price,
        lineTotal,
      };
    });

    const rate = Number(taxRate) !== undefined ? Number(taxRate) : 18;
    const taxAmount = (subtotal * rate) / 100;
    const grandTotal = subtotal + taxAmount;

    const quotation = await prisma.quotation.create({
      data: {
        quotationNumber,
        customerId,
        quotationDate: new Date(),
        validUntilDate,
        status: "DRAFT",
        notes: notes?.trim() || null,
        terms:
          terms?.trim() ||
          "1. Prices are valid for 15 days from date of issue.\n2. GST will be applicable as per prevailing statutory rates (18%).\n3. Delivery subject to stock availability and prior sale.\n4. Subject to Hyderabad jurisdiction.",
        subtotal,
        taxRate: rate,
        taxAmount,
        grandTotal,
        createdByUserId: user.id,
        items: {
          create: qtnItemsData,
        },
      },
      include: {
        customer: true,
        items: { include: { product: true } },
      },
    });

    await createAuditLog({
      entityType: "QUOTATION",
      entityId: quotation.id,
      action: "CREATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { quotationNumber: quotation.quotationNumber, customer: customer.name, grandTotal },
    });

    return NextResponse.json({ success: true, quotation });
  } catch (error: unknown) {
    console.error("Quotation POST error:", error);
    return NextResponse.json({ error: "Failed to create quotation" }, { status: 500 });
  }
}
