import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { parseProductWorkbook } from "@/lib/product-import";
import { importProducts } from "@/lib/product-catalogue";

/**
 * POST multipart: file=<xlsx|csv>, mode=append|replace, preview=1 (optional: parse only),
 * categoryId=<id> (optional: put every product in that category).
 * Accepts the client's catalogue workbook or the simple upload template.
 */
export async function POST(request: Request) {
  const user = await requireModule(request, "products", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const form = await request.formData();
    const file = form.get("file");
    const mode = form.get("mode") === "replace" ? "replace" : "append";
    const preview = form.get("preview") === "1";
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose an Excel or CSV file" }, { status: 400 });
    if (file.size > 10 * 1024 * 1024) return NextResponse.json({ error: "File is larger than 10 MB" }, { status: 400 });
    if (mode === "replace" && user.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Only the Super Admin can replace the whole catalogue" }, { status: 403 });
    }

    // Categories as they exist now (including ones the admin created), and an optional
    // "put everything in this category" choice from the upload dialog
    const categories = await prisma.productCategory.findMany({ select: { id: true, name: true } });
    const chosenId = String(form.get("categoryId") || "");
    const chosen = chosenId ? categories.find((c) => c.id === chosenId) : null;
    if (chosenId && !chosen) return NextResponse.json({ error: "The chosen category no longer exists" }, { status: 400 });
    const { products, errors } = parseProductWorkbook(Buffer.from(await file.arrayBuffer()), {
      known: categories.map((c) => c.name),
      forceCategory: chosen?.name ?? null,
    });
    const byCategory: Record<string, number> = {};
    products.forEach((p) => (byCategory[p.category] = (byCategory[p.category] || 0) + 1));
    if (preview || products.length === 0) {
      return NextResponse.json({ success: true, preview: true, total: products.length, byCategory, errors, sample: products.slice(0, 8) });
    }

    const result = await prisma.$transaction((tx) => importProducts(tx, products, mode), { timeout: 120000 });
    await createAuditLog({
      entityType: "PRODUCT",
      entityId: "bulk-import",
      action: mode === "replace" ? "BULK_REPLACE" : "BULK_IMPORT",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { file: file.name, ...result, byCategory },
    });
    return NextResponse.json({ success: true, ...result, byCategory, errors });
  } catch (error) {
    console.error("Product import error:", error);
    return NextResponse.json({ error: "Could not read that file. Use the template or the catalogue workbook format." }, { status: 400 });
  }
}
