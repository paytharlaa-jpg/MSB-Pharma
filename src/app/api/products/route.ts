import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || "";
    const category = searchParams.get("category") || "";

    const where: any = {};
    if (search.trim()) {
      where.OR = [
        { name: { contains: search.trim(), mode: "insensitive" } },
        { sku: { contains: search.trim(), mode: "insensitive" } },
        { casNumber: { contains: search.trim(), mode: "insensitive" } },
        { therapeuticCategory: { contains: search.trim(), mode: "insensitive" } },
      ];
    }
    if (category.trim()) {
      where.category = { slug: category.trim() };
    }

    // Enquiry forms / public pages: only active products the admin has approved for the website,
    // with just the fields a picker needs (no stock or batch details leave the server).
    if (searchParams.get("public") === "true") {
      const [products, categories] = await Promise.all([
        prisma.product.findMany({
          where: { ...where, isActive: true, isApprovedForPublic: true },
          orderBy: { name: "asc" },
          select: { id: true, sku: true, name: true, casNumber: true, grade: true, therapeuticCategory: true, ihDmf: true, subCategory: true, strength: true, description: true, unitOfMeasurement: true, category: { select: { id: true, name: true, slug: true } } },
        }),
        prisma.productCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, slug: true, description: true, sortOrder: true } }),
      ]);
      return NextResponse.json({ success: true, products, categories });
    }

    const products = await prisma.product.findMany({
      where,
      orderBy: { name: "asc" },
      include: {
        category: true,
        batches: {
          select: {
            id: true,
            batchNumber: true,
            currentQuantity: true,
            expiryDate: true,
            storageLocation: true,
          },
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

    const categories = await prisma.productCategory.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { products: true } } },
    });

    return NextResponse.json({ success: true, products, categories });
  } catch (error: unknown) {
    console.error("Products GET error:", error);
    return NextResponse.json({ error: "Failed to fetch products" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireModule(request, "products", { write: true });
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const {
      sku,
      name,
      categoryId,
      categoryName,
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

    if (!name || !name.trim()) {
      return NextResponse.json({ error: "Product name is required" }, { status: 400 });
    }

    // Resolve or generate SKU if not provided
    let finalSku = sku?.trim();
    if (!finalSku) {
      const initials = name
        .trim()
        .split(" ")
        .map((w: string) => w[0])
        .join("")
        .toUpperCase()
        .slice(0, 4);
      finalSku = `MSB-${initials}-${Date.now().toString().slice(-4)}`;
    }

    // Check SKU uniqueness
    const existingSku = await prisma.product.findUnique({
      where: { sku: finalSku },
    });
    if (existingSku) {
      return NextResponse.json({ error: `SKU "${finalSku}" already exists` }, { status: 400 });
    }

    // Resolve category
    let finalCategoryId = categoryId;
    if (!finalCategoryId && categoryName) {
      const slug = categoryName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const cat = await prisma.productCategory.upsert({
        where: { slug },
        update: {},
        create: { name: categoryName.trim(), slug },
      });
      finalCategoryId = cat.id;
    }

    if (!finalCategoryId) {
      // Pick first category or create default
      let defaultCat = await prisma.productCategory.findFirst();
      if (!defaultCat) {
        defaultCat = await prisma.productCategory.create({
          data: { name: "Active Pharmaceutical Ingredients (APIs)", slug: "apis" },
        });
      }
      finalCategoryId = defaultCat.id;
    }

    const product = await prisma.product.create({
      data: {
        sku: finalSku,
        name: name.trim(),
        categoryId: finalCategoryId,
        grade: grade?.trim() || null,
        subCategory: subCategory?.trim() || null,
        strength: strength?.trim() || null,
        therapeuticCategory: therapeuticCategory?.trim() || null,
        casNumber: casNumber?.trim() || null,
        ihDmf: ihDmf?.trim() || null,
        description: description?.trim() || null,
        unitOfMeasurement: unitOfMeasurement?.trim() || "KG",
        minimumStock: Number(minimumStock) || 0,
        isApprovedForPublic: isApprovedForPublic !== undefined ? Boolean(isApprovedForPublic) : true,
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      },
      include: {
        category: true,
      },
    });

    await createAuditLog({
      entityType: "PRODUCT",
      entityId: product.id,
      action: "CREATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { name: product.name, sku: product.sku },
    });

    return NextResponse.json({ success: true, product });
  } catch (error: unknown) {
    console.error("Product POST error:", error);
    return NextResponse.json({ error: "Failed to create product" }, { status: 500 });
  }
}
