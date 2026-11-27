import { NextResponse } from "next/server";
import { requireModule } from "@/lib/auth";
import { stockLedger, productMovements } from "@/lib/stock";
import { buildRegisterWorkbook } from "@/lib/register-export";
import { xlsxResponse, parseDate } from "@/lib/doc-totals";

function period(sp: URLSearchParams) {
  const now = new Date();
  // Default: current financial year (1 April) to today
  const fyStart = new Date(now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1, 3, 1);
  const from = parseDate(sp.get("from")) ?? fyStart;
  from.setHours(0, 0, 0, 0);
  const to = parseDate(sp.get("to")) ?? now;
  to.setHours(23, 59, 59, 999);
  return { from, to };
}

/**
 * Stock ledger: opening, receipts (GRN / sales return), dispatches (tax + export invoices),
 * manual adjustments and closing for each product. ?productId= gives the movement detail.
 */
export async function GET(request: Request) {
  const user = await requireModule(request, "inventory");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sp = new URL(request.url).searchParams;
  const { from, to } = period(sp);
  const xlsx = sp.get("format") === "xlsx";
  const fmt = (d: Date) => d.toLocaleDateString("en-IN");
  const productId = sp.get("productId");

  if (productId) {
    const detail = await productMovements(productId, from, to);
    if (!xlsx) return NextResponse.json({ success: true, from, to, ...detail });
  }

  const rows = await stockLedger(from, to, { categoryId: sp.get("categoryId"), onlyMoving: sp.get("all") !== "1" });
  if (!xlsx) return NextResponse.json({ success: true, from, to, rows });

  const t = (k: "receipts" | "dispatches") => rows.reduce((a, r) => a + r[k], 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });
  const buf = await buildRegisterWorkbook({
    sheetName: "Stock Ledger",
    title: "STOCK LEDGER",
    note: `MSB PHARMACHEM. Period ${fmt(from)} to ${fmt(to)}. Receipts = GRN accepted qty + sales returns restocked; Dispatches = tax & export invoices. Generated ${new Date().toLocaleString("en-IN")}.`,
    summary: `Products: ${rows.length}   |   Total receipts: ${t("receipts")}   |   Total dispatches: ${t("dispatches")}`,
    columns: [
      { header: "Sr", key: "sr", width: 5, type: "int" },
      { header: "Product", key: "name", width: 34 },
      { header: "Code", key: "sku", width: 12 },
      { header: "Category", key: "category", width: 16 },
      { header: "Unit", key: "unit", width: 7 },
      { header: "Opening", key: "opening", width: 11, type: "qty" },
      { header: "Receipts", key: "receipts", width: 11, type: "qty" },
      { header: "Dispatches", key: "dispatches", width: 11, type: "qty" },
      { header: "Adjustments", key: "adjustments", width: 11, type: "qty" },
      { header: "Closing", key: "closing", width: 11, type: "qty" },
      { header: "Min. Stock", key: "minimumStock", width: 10, type: "qty" },
    ],
    rows: rows.map((r, i) => ({ ...r, sr: i + 1 })),
    freezeColumns: 2,
  });
  return xlsxResponse(buf, `MSB_Stock_Ledger_${from.toISOString().slice(0, 10)}_to_${to.toISOString().slice(0, 10)}.xlsx`);
}
