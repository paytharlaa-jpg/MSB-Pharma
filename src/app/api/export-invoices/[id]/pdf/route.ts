import { NextResponse } from "next/server";
import { requireModule } from "@/lib/auth";
import { loadExport, exportDocData } from "@/lib/export-data";
import { loadCompanyProfile } from "@/lib/invoice-profile-server";
import { renderExportInvoice, renderPackingList } from "@/lib/doc-renderers";
import { pdfResponse } from "@/lib/doc-totals";

/** ?doc=packing for the Packing List, otherwise the Export Invoice. ?download=1 to save. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireModule(request, "export-invoices");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const e = await loadExport((await params).id);
  if (!e) return NextResponse.json({ error: "Export invoice not found" }, { status: 404 });
  const sp = new URL(request.url).searchParams;
  const profile = await loadCompanyProfile();
  const data = exportDocData(e);
  const packing = sp.get("doc") === "packing";
  const buf = packing ? renderPackingList(data, profile) : renderExportInvoice(data, profile);
  return pdfResponse(buf, `${packing ? e.packingListNumber || "Packing_List" : e.invoiceNumber}.pdf`, sp.get("download") !== "1");
}
