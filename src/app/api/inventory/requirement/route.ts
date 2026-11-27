import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { purchaseRequirement } from "@/lib/stock";
import { buildRegisterWorkbook } from "@/lib/register-export";
import { xlsxResponse } from "@/lib/doc-totals";
import { canUserAccessModule } from "@/lib/permissions";

/** Required qty = accepted quotation qty − closing stock − open PO qty. ?format=xlsx to download. */
export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user || !(canUserAccessModule(user, "inventory") || canUserAccessModule(user, "purchasing"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rows = await purchaseRequirement();
  if (new URL(request.url).searchParams.get("format") !== "xlsx") return NextResponse.json({ success: true, rows });
  const buf = await buildRegisterWorkbook({
    sheetName: "Purchase Requirement",
    title: "PURCHASE REQUIREMENT",
    note: `MSB PHARMACHEM. Required Qty = Accepted Quotation Qty − Closing Stock − Open PO Qty. Generated ${new Date().toLocaleString("en-IN")}.`,
    summary: `Products: ${rows.length}   |   To purchase: ${rows.filter((r) => r.requiredQty > 0).length}`,
    columns: [
      { header: "Sr", key: "sr", width: 5, type: "int" },
      { header: "Product", key: "name", width: 34 },
      { header: "Code", key: "sku", width: 12 },
      { header: "CAS No.", key: "casNumber", width: 14 },
      { header: "Category", key: "category", width: 16 },
      { header: "Unit", key: "unit", width: 7 },
      { header: "Accepted Quotation Qty", key: "acceptedQty", width: 13, type: "qty" },
      { header: "Closing Stock", key: "closingStock", width: 12, type: "qty" },
      { header: "Open PO Qty", key: "openPoQty", width: 12, type: "qty" },
      { header: "Required Qty", key: "requiredQty", width: 12, type: "qty" },
      { header: "Quotations", key: "quotations", width: 26, type: "longtext" },
      { header: "Customers", key: "customers", width: 28, type: "longtext" },
      { header: "Open POs", key: "openPos", width: 22, type: "longtext" },
    ],
    rows: rows.map((r, i) => ({ ...r, sr: i + 1 })),
    freezeColumns: 2,
  });
  return xlsxResponse(buf, `MSB_Purchase_Requirement_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
