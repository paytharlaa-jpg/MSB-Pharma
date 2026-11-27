import { NextResponse } from "next/server";
import { requireModule } from "@/lib/auth";
import { loadReturn, returnDocData } from "@/lib/export-data";
import { loadCompanyProfile } from "@/lib/invoice-profile-server";
import { renderSalesReturn } from "@/lib/doc-renderers";
import { pdfResponse } from "@/lib/doc-totals";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireModule(request, "sales-returns");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const r = await loadReturn((await params).id);
  if (!r) return NextResponse.json({ error: "Sales return not found" }, { status: 404 });
  const buf = renderSalesReturn(returnDocData(r), await loadCompanyProfile());
  return pdfResponse(buf, `${r.returnNumber}.pdf`, new URL(request.url).searchParams.get("download") !== "1");
}
