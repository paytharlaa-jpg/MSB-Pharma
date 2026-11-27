/**
 * Copies every table between databases through a JSON file.
 *
 *   node scripts/db-transfer.js export backups/data.json   (reads the database in DATABASE_URL)
 *   node scripts/db-transfer.js import backups/data.json   (writes into an EMPTY database in DATABASE_URL)
 *
 * Tables are written parents-first so foreign keys are satisfied; dates are restored from the
 * Prisma schema, so the same file works across SQLite and PostgreSQL.
 */
const fs = require("fs");
const path = require("path");
const { PrismaClient, Prisma } = require("@prisma/client");

// Parents before children (foreign keys)
const ORDER = [
  "User", "Customer", "Supplier", "ProductCategory", "Product", "ProductBatch", "StockAdjustment",
  "Enquiry", "EnquiryNote", "PurchaseOrder", "PurchaseOrderItem", "PurchasePayment", "GoodsReceiptNote", "GRNItem",
  "Quotation", "QuotationItem", "Invoice", "InvoiceItem", "PaymentRecord", "DeliveryChallan", "DeliveryChallanItem",
  "DocumentSequence", "AuditLog", "BlogPost", "SiteSettings", "PasswordResetToken", "Notification",
  "ProformaInvoice", "ProformaItem", "ExportInvoice", "ExportInvoiceItem", "SalesReturn", "SalesReturnItem",
];

const key = (model) => model.charAt(0).toLowerCase() + model.slice(1);

async function main() {
  const [mode, file] = process.argv.slice(2);
  if (!["export", "import"].includes(mode) || !file) {
    console.error("Usage: node scripts/db-transfer.js export|import <file.json>");
    process.exit(1);
  }
  const models = Prisma.dmmf.datamodel.models;
  const missing = models.map((m) => m.name).filter((n) => !ORDER.includes(n));
  if (missing.length) throw new Error(`Add these models to ORDER: ${missing.join(", ")}`);
  const prisma = new PrismaClient();

  try {
    if (mode === "export") {
      const out = {};
      for (const m of ORDER) out[m] = await prisma[key(m)].findMany();
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(out));
      for (const m of ORDER) if (out[m].length) console.log(`${m.padEnd(20)} ${out[m].length}`);
      console.log(`Exported to ${file}`);
      return;
    }

    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const m of ORDER) {
      const existing = await prisma[key(m)].count();
      if (existing) throw new Error(`Target table ${m} already has ${existing} rows. Import needs an empty database.`);
    }
    const dateFields = Object.fromEntries(models.map((m) => [m.name, m.fields.filter((f) => f.kind === "scalar" && f.type === "DateTime").map((f) => f.name)]));
    for (const m of ORDER) {
      const rows = (data[m] || []).map((r) => {
        const row = { ...r };
        for (const f of dateFields[m]) if (row[f]) row[f] = new Date(row[f]);
        return row;
      });
      for (let i = 0; i < rows.length; i += 500) await prisma[key(m)].createMany({ data: rows.slice(i, i + 500) });
      if (rows.length) console.log(`${m.padEnd(20)} ${rows.length}`);
    }
    console.log("Import finished.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
