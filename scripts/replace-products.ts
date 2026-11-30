/**
 * Replaces the whole product catalogue with the client's workbook.
 *   npx tsx scripts/replace-products.ts "<path to Products list.xlsx>"
 * (set DATABASE_URL to target a specific database, e.g. the live one)
 *
 * Same logic as Product Master > Bulk Upload > "Replace catalogue":
 * old document lines keep the product name as text; old products, their stock batches and
 * movements are removed; categories become APIs, Intermediates, Excipients, Impurities,
 * Specialty Chemicals, Pellets (old category slugs are renamed so website links keep working).
 */
import fs from "fs";
import { PrismaClient } from "@prisma/client";
import { parseProductWorkbook, CATEGORY_DEFS } from "../src/lib/product-import";
import { importProducts } from "../src/lib/product-catalogue";

const prisma = new PrismaClient();

async function main() {
  const file = process.argv[2];
  if (!file || !fs.existsSync(file)) throw new Error("Pass the path to the products workbook");
  const { products, errors } = parseProductWorkbook(fs.readFileSync(file), { known: CATEGORY_DEFS.map((c) => c.name) });
  if (errors.length) console.warn("Parse warnings:", errors);
  if (!products.length) throw new Error("No products found in the workbook");

  await prisma.$transaction(
    async (tx) => {
      const renames: Record<string, string> = {
        "intermediates-raw-materials": "intermediates",
        "impurity-standards": "impurities",
        "chemicals-solvents": "specialty-chemicals",
      };
      for (const [from, to] of Object.entries(renames)) {
        const c = await tx.productCategory.findUnique({ where: { slug: from } });
        const exists = await tx.productCategory.findUnique({ where: { slug: to } });
        if (c && !exists) await tx.productCategory.update({ where: { id: c.id }, data: { slug: to, name: `${to}-tmp` } });
      }
      for (const [i, def] of CATEGORY_DEFS.entries()) {
        await tx.productCategory.upsert({
          where: { slug: def.slug },
          update: { name: def.name, description: def.description, sortOrder: i + 1 },
          create: { name: def.name, slug: def.slug, description: def.description, sortOrder: i + 1 },
        });
      }
      const result = await importProducts(tx, products, "replace");
      await tx.productCategory.deleteMany({ where: { slug: { notIn: CATEGORY_DEFS.map((d) => d.slug) }, products: { none: {} } } });
      console.log(`Removed ${result.removed} products, imported ${result.added}.`);
    },
    { timeout: 120000 }
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
