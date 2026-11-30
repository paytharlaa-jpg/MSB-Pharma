/**
 * One-time fix (30 Nov 2026): products uploaded for "Veterinary API's" landed in "APIs" because the
 * old upload matched categories by keyword. Moves them, gives them VET- codes, and switches off the
 * duplicate Albendazole (the file repeated the one already added by hand).
 *
 *   node -r dotenv/config scripts/fix-veterinary-category.js          (dry run: shows the plan)
 *   node -r dotenv/config scripts/fix-veterinary-category.js --apply  (makes the changes)
 */
const { PrismaClient } = require("@prisma/client");

const VET_NAMES = [
  "Albendazole", "Diminazene Aceturate", "Ricobendazole", "Fenbendazole", "Oxfendazole",
  "Nitroxynil", "Triclabendazole", "Butaphosphan", "Phenylbutazone", "Buparvaquone",
];

async function main() {
  const apply = process.argv.includes("--apply");
  const prisma = new PrismaClient();
  try {
    const vet = await prisma.productCategory.findFirst({ where: { slug: "veterinary-api-s" } });
    const apis = await prisma.productCategory.findFirst({ where: { slug: "apis" } });
    if (!vet || !apis) throw new Error("Category Veterinary API's or APIs not found");

    const inVet = await prisma.product.findMany({ where: { categoryId: vet.id }, orderBy: { createdAt: "asc" } });
    const wrong = await prisma.product.findMany({ where: { categoryId: apis.id, name: { in: VET_NAMES } }, orderBy: { sku: "asc" } });
    const vetNames = new Set(inVet.map((p) => p.name.toLowerCase()));

    const plan = [];
    for (const p of inVet) plan.push({ id: p.id, name: p.name, from: `${vet.name} ${p.sku}`, move: false, deactivate: false });
    for (const p of wrong) {
      const dup = vetNames.has(p.name.toLowerCase());
      plan.push({ id: p.id, name: p.name, from: `${apis.name} ${p.sku}`, move: true, deactivate: dup });
    }
    // Active products first (VET-001…), switched-off duplicates last
    plan.sort((a, b) => Number(a.deactivate) - Number(b.deactivate));
    plan.forEach((x, i) => (x.sku = `VET-${String(i + 1).padStart(3, "0")}`));

    for (const x of plan) {
      console.log(`${x.name.padEnd(22)} ${x.from.padEnd(26)} -> ${vet.name} ${x.sku}${x.deactivate ? "  (duplicate: switched off)" : ""}`);
    }
    const missing = VET_NAMES.filter((nm) => !plan.some((x) => x.name === nm));
    if (missing.length) console.log("Not found:", missing.join(", "));
    if (!apply) return console.log(`\nDry run only (${plan.length} products). Add --apply to make the changes.`);

    const taken = await prisma.product.findMany({ where: { sku: { in: plan.map((x) => x.sku) }, id: { notIn: plan.map((x) => x.id) } }, select: { sku: true } });
    if (taken.length) throw new Error(`Codes already used: ${taken.map((t) => t.sku).join(", ")}`);

    await prisma.$transaction(async (tx) => {
      // temporary codes first so the unique SKU constraint never clashes mid-way
      for (const x of plan) await tx.product.update({ where: { id: x.id }, data: { sku: `TMP-${x.id}` } });
      for (const x of plan) {
        await tx.product.update({
          where: { id: x.id },
          data: { sku: x.sku, ...(x.move ? { categoryId: vet.id } : {}), ...(x.deactivate ? { isActive: false, isApprovedForPublic: false } : {}) },
        });
      }
      const admin = await tx.user.findFirst({ where: { role: "SUPER_ADMIN" }, select: { id: true, email: true } });
      if (admin) {
        await tx.auditLog.create({
          data: {
            entityType: "PRODUCT",
            entityId: "veterinary-fix",
            action: "BULK_UPDATE",
            performedByUserId: admin.id,
            userEmail: admin.email,
            details: JSON.stringify({ note: "Moved uploaded Veterinary API products out of APIs; duplicate Albendazole switched off", products: plan.map((x) => `${x.name} ${x.from} -> ${x.sku}`) }),
          },
        });
      }
    });
    console.log(`\nDone: ${plan.filter((x) => x.move).length} moved, ${plan.filter((x) => x.deactivate).length} switched off, ${plan.length} re-coded.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
