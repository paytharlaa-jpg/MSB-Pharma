import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { slugify } from "@/lib/product-catalogue";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "products", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id } = await params;
    const { name, description, sortOrder } = await request.json();
    const clean = typeof name === "string" ? name.trim() : "";
    if (!clean) return NextResponse.json({ error: "Category name is required" }, { status: 400 });
    const clash = await prisma.productCategory.findFirst({ where: { name: clean, NOT: { id } } });
    if (clash) return NextResponse.json({ error: `Category "${clean}" already exists` }, { status: 400 });
    const current = await prisma.productCategory.findUnique({ where: { id } });
    if (!current) return NextResponse.json({ error: "Category not found" }, { status: 404 });
    // Keep the URL slug stable for the built-in categories so website links keep working
    const builtIn = ["apis", "intermediates", "excipients", "impurities", "specialty-chemicals", "pellets"].includes(current.slug);
    let slug = builtIn ? current.slug : slugify(clean);
    if (!builtIn && (await prisma.productCategory.findFirst({ where: { slug, NOT: { id } } }))) slug = `${slug}-${Date.now().toString().slice(-4)}`;
    const category = await prisma.productCategory.update({
      where: { id },
      data: {
        name: clean,
        slug,
        description: typeof description === "string" ? description.trim() || null : current.description,
        sortOrder: typeof sortOrder === "number" ? sortOrder : current.sortOrder,
      },
    });
    await createAuditLog({ entityType: "CATEGORY", entityId: id, action: "UPDATE", performedByUserId: user.id, userEmail: user.email, details: { from: current.name, to: clean } });
    return NextResponse.json({ success: true, category });
  } catch (error) {
    console.error("Category PUT error:", error);
    return NextResponse.json({ error: "Failed to update category" }, { status: 500 });
  }
}

/** DELETE /api/categories/:id?moveTo=<categoryId> (moveTo is required when the category has products). */
export async function DELETE(request: Request, { params }: Ctx) {
  const user = await requireModule(request, "products", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id } = await params;
    const moveTo = new URL(request.url).searchParams.get("moveTo");
    const cat = await prisma.productCategory.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
    if (!cat) return NextResponse.json({ error: "Category not found" }, { status: 404 });
    if (cat._count.products > 0) {
      if (!moveTo || moveTo === id) {
        return NextResponse.json(
          { error: `"${cat.name}" has ${cat._count.products} products. Choose a category to move them to first.`, needsMove: true },
          { status: 400 }
        );
      }
      const target = await prisma.productCategory.findUnique({ where: { id: moveTo } });
      if (!target) return NextResponse.json({ error: "Target category not found" }, { status: 400 });
      await prisma.product.updateMany({ where: { categoryId: id }, data: { categoryId: moveTo } });
    }
    await prisma.productCategory.delete({ where: { id } });
    await createAuditLog({ entityType: "CATEGORY", entityId: id, action: "DELETE", performedByUserId: user.id, userEmail: user.email, details: { name: cat.name, movedProductsTo: moveTo, count: cat._count.products } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Category DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete category" }, { status: 500 });
  }
}
