import { NextResponse } from "next/server";
import { requireModule } from "@/lib/auth";
import { loadProforma, proformaDocData } from "@/lib/proforma-data";
import { loadCompanyProfile } from "@/lib/invoice-profile-server";
import { renderSalesDoc } from "@/lib/doc-renderers";
import { pdfResponse } from "@/lib/doc-totals";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireModule(request, "proformas");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const p = await loadProforma((await params).id);
  if (!p) return NextResponse.json({ error: "Proforma not found" }, { status: 404 });
  const buf = renderSalesDoc(proformaDocData(p), await loadCompanyProfile());
  return pdfResponse(buf, `${p.proformaNumber}.pdf`, new URL(request.url).searchParams.get("download") !== "1");
}
