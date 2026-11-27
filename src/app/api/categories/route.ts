import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { slugify } from "@/lib/product-catalogue";

/** Product categories with product counts (Product Master). */
export async function GET(request: Request) {
  const user = await requireModule(request, "products");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const categories = await prisma.productCategory.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: true } } },
  });
  return NextResponse.json({ success: true, categories });
}

export async function POST(request: Request) {
  const user = await requireModule(request, "products", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { name, description } = await request.json();
    const clean = typeof name === "string" ? name.trim() : "";
    if (!clean) return NextResponse.json({ error: "Category name is required" }, { status: 400 });
    const slug = slugify(clean);
    const clash = await prisma.productCategory.findFirst({ where: { OR: [{ slug }, { name: clean }] } });
    if (clash) return NextResponse.json({ error: `Category "${clash.name}" already exists` }, { status: 400 });
    const category = await prisma.productCategory.create({
      data: {
        name: clean,
        slug,
        description: typeof description === "string" && description.trim() ? description.trim() : null,
        sortOrder: (await prisma.productCategory.count()) + 1,
      },
    });
    await createAuditLog({ entityType: "CATEGORY", entityId: category.id, action: "CREATE", performedByUserId: user.id, userEmail: user.email, details: { name: clean } });
    return NextResponse.json({ success: true, category });
  } catch (error) {
    console.error("Category POST error:", error);
    return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
  }
}
