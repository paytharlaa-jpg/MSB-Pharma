import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  const authUser = await requireModule(request, "customers");
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || "";

    const where: any = {};
    if (search.trim()) {
      where.OR = [
        { name: { contains: search.trim(), mode: "insensitive" } },
        { contactPerson: { contains: search.trim(), mode: "insensitive" } },
        { email: { contains: search.trim(), mode: "insensitive" } },
        { phone: { contains: search.trim(), mode: "insensitive" } },
        { gstin: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    const customers = await prisma.customer.findMany({
      where,
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: { quotations: true, invoices: true, deliveryChallans: true },
        },
      },
    });
    return NextResponse.json({ success: true, customers });
  } catch (error: unknown) {
    console.error("Customers GET error:", error);
    return NextResponse.json({ error: "Failed to fetch customers" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireModule(request, "customers", { write: true });
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { name, contactPerson, email, phone, address, gstin, pan, notes, city, state, country, salesPerson } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: "Customer/Company name is required" }, { status: 400 });
    }

    const customer = await prisma.customer.create({
      data: {
        name: name.trim(),
        contactPerson: contactPerson?.trim() || null,
        email: email?.trim() || null,
        phone: phone?.trim() || null,
        address: address?.trim() || null,
        gstin: gstin?.trim() || null,
        pan: pan?.trim() || null,
        notes: notes?.trim() || null,
        city: city?.trim() || null,
        state: state?.trim() || null,
        country: country?.trim() || "India",
        salesPerson: salesPerson?.trim() || null,
      },
    });

    await createAuditLog({
      entityType: "CUSTOMER",
      entityId: customer.id,
      action: "CREATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { name: customer.name, gstin: customer.gstin },
    });

    return NextResponse.json({ success: true, customer });
  } catch (error: unknown) {
    console.error("Customer POST error:", error);
    return NextResponse.json({ error: "Failed to create customer" }, { status: 500 });
  }
}
