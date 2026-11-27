import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { buildRegisterWorkbook } from "@/lib/register-export";

/** Full product list (same columns as the upload template, so it can be edited and re-uploaded). */
export async function GET(request: Request) {
  const user = await requireModule(request, "products");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const category = new URL(request.url).searchParams.get("category");
  const products = await prisma.product.findMany({
    where: category && category !== "ALL" ? { category: { slug: category } } : {},
    include: { category: true },
    orderBy: [{ category: { sortOrder: "asc" } }, { sku: "asc" }],
  });
  const counts: Record<string, number> = {};
  products.forEach((p) => (counts[p.category.name] = (counts[p.category.name] || 0) + 1));
  const buf = await buildRegisterWorkbook({
    sheetName: "Products",
    title: "MSB PHARMACHEM PRODUCT MASTER",
    note: `Product list generated ${new Date().toLocaleString("en-IN")}. The columns match the bulk-upload template, so this file can be edited and uploaded again.`,
    summary: `Total products: ${products.length}   |   ${Object.entries(counts)
      .map(([k, v]) => `${k}: ${v}`)
      .join("   |   ")}`,
    columns: [
      { header: "SKU", key: "sku", width: 10 },
      { header: "Category", key: "category", width: 20 },
      { header: "Product Name", key: "name", width: 52, type: "longtext" },
      { header: "CAS Number", key: "cas", width: 14 },
      { header: "Grade", key: "grade", width: 14 },
      { header: "Therapeutic Category / End Use", key: "thera", width: 30 },
      { header: "Sub-Category", key: "sub", width: 24 },
      { header: "Strength", key: "strength", width: 12 },
      { header: "IH-DMF", key: "dmf", width: 8 },
      { header: "UOM", key: "uom", width: 6 },
      { header: "On Website", key: "web", width: 10 },
      { header: "Active", key: "active", width: 8 },
    ],
    rows: products.map((p) => ({
      sku: p.sku,
      category: p.category.name,
      name: p.name,
      cas: p.casNumber || "",
      grade: p.grade || "",
      thera: p.therapeuticCategory || "",
      sub: p.subCategory || "",
      strength: p.strength || "",
      dmf: p.ihDmf || "",
      uom: p.unitOfMeasurement,
      web: p.isApprovedForPublic ? "Yes" : "No",
      active: p.isActive ? "Yes" : "No",
    })),
    freezeColumns: 3,
  });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="MSB_Product_List_${new Date().toISOString().slice(0, 10)}.xlsx"`,
    },
  });
}
