import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { generateDocumentNumber } from "@/lib/document-number";
import { postInvoiceStock } from "@/lib/doc-stock";
import { createAuditLog } from "@/lib/audit";
import { parseInvoiceInput, invoiceSearchWhere, InvoiceInput } from "@/lib/invoice-input";

export async function GET(request: Request) {
  const user = await requireModule(request, "invoices");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("search") || "").trim();
    const paymentStatus = searchParams.get("paymentStatus") || "";

    const invoices = await prisma.invoice.findMany({
      where: { ...invoiceSearchWhere(q), ...(paymentStatus ? { paymentStatus } : {}) },
      orderBy: { invoiceDate: "desc" },
      include: { items: { orderBy: { id: "asc" } }, payments: { orderBy: { paymentDate: "asc" } } },
    });

    // Distinct past customers, so the form can auto-fill details for repeat buyers
    const customers = await prisma.invoice.findMany({
      distinct: ["customerName"],
      orderBy: { invoiceDate: "desc" },
      select: {
        customerName: true,
        customerGstin: true,
        customerAddress: true,
        customerPhone: true,
        customerEmail: true,
        placeOfSupply: true,
        category: true,
      },
    });

    return NextResponse.json({ success: true, invoices, customers });
  } catch (error: unknown) {
    console.error("Invoices GET error:", error);
    return NextResponse.json({ error: "Failed to fetch invoices" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await requireModule(request, "invoices", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { errors, data, items } = parseInvoiceInput((await request.json()) as InvoiceInput);
    if (errors.length) return NextResponse.json({ error: errors.join(". ") }, { status: 400 });

    const invoice = await prisma.$transaction(async (tx) => {
      const invoiceNumber = await generateDocumentNumber("INV", tx);
      const created = await tx.invoice.create({
        data: {
          ...data,
          invoiceNumber,
          status: "ISSUED",
          paymentStatus: "UNPAID",
          paidAmount: 0,
          balanceAmount: data.grandTotal,
          createdByUserId: user.id,
          items: { create: items },
        },
        include: { items: { orderBy: { id: "asc" } }, payments: true },
      });
      await postInvoiceStock(tx, created.id, user.id);
      return created;
    });
    const invoiceNumber = invoice.invoiceNumber;

    await createAuditLog({
      entityType: "INVOICE",
      entityId: invoice.id,
      action: "CREATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { invoiceNumber, customerName: data.customerName, grandTotal: data.grandTotal },
    });

    return NextResponse.json({ success: true, invoice });
  } catch (error: unknown) {
    console.error("Invoices POST error:", error);
    return NextResponse.json({ error: "Failed to create invoice" }, { status: 500 });
  }
}
