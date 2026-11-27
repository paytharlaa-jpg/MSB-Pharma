import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

/**
 * Pick-lists for document forms (quotation, proforma, PO, export invoice, sales return).
 * ?include=customers,suppliers,products,employees  — minimal fields only, any signed-in user.
 */
export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const want = new Set((new URL(request.url).searchParams.get("include") || "customers,suppliers,products").split(","));
  // Current employees (for "Assigned to"): active logins, not people who have left
  const employees = want.has("employees")
    ? await prisma.user.findMany({ where: { isActive: true, lastWorkingDate: null }, orderBy: { name: "asc" }, select: { id: true, name: true, designation: true } })
    : [];
  const [customers, suppliers, products] = await Promise.all([
    want.has("customers")
      ? prisma.customer.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true, contactPerson: true, phone: true, email: true, address: true, city: true, state: true, country: true, gstin: true, isBlocked: true, blockReason: true },
        })
      : [],
    want.has("suppliers")
      ? prisma.supplier.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true, contactPerson: true, phone: true, email: true, address: true, city: true, state: true, country: true, gstin: true, isBlocked: true, blockReason: true },
        })
      : [],
    want.has("products")
      ? prisma.product.findMany({
          where: { isActive: true },
          orderBy: { name: "asc" },
          select: { id: true, name: true, sku: true, casNumber: true, grade: true, unitOfMeasurement: true, category: { select: { name: true } } },
        })
      : [],
  ]);
  return NextResponse.json({ success: true, customers, suppliers, products, employees });
}
