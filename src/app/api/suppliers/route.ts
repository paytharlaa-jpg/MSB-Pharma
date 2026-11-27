import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  const authUser = await requireModule(request, "suppliers");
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

    const suppliers = await prisma.supplier.findMany({
      where,
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: { purchaseOrders: true, goodsReceiptNotes: true, batches: true },
        },
      },
    });
    return NextResponse.json({ success: true, suppliers });
  } catch (error: unknown) {
    console.error("Suppliers GET error:", error);
    return NextResponse.json({ error: "Failed to fetch suppliers" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireModule(request, "suppliers", { write: true });
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { name, contactPerson, email, phone, address, gstin, pan, notes, city, state, country, drugLicenceNo } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: "Supplier/Manufacturer name is required" }, { status: 400 });
    }

    const supplier = await prisma.supplier.create({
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
        drugLicenceNo: drugLicenceNo?.trim() || null,
      },
    });

    await createAuditLog({
      entityType: "SUPPLIER",
      entityId: supplier.id,
      action: "CREATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { name: supplier.name, gstin: supplier.gstin },
    });

    return NextResponse.json({ success: true, supplier });
  } catch (error: unknown) {
    console.error("Supplier POST error:", error);
    return NextResponse.json({ error: "Failed to create supplier" }, { status: 500 });
  }
}
