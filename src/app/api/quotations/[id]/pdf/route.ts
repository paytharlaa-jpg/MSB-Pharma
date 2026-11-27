import { NextResponse } from "next/server";
import { requireModule } from "@/lib/auth";
import { loadQuotation, quotationDocData } from "@/lib/quotation-data";
import { loadCompanyProfile } from "@/lib/invoice-profile-server";
import { renderSalesDoc } from "@/lib/doc-renderers";
import { pdfResponse } from "@/lib/doc-totals";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireModule(request, "quotations");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = await loadQuotation((await params).id);
  if (!q) return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
  const buf = renderSalesDoc(quotationDocData(q), await loadCompanyProfile());
  return pdfResponse(buf, `${q.quotationNumber}.pdf`, new URL(request.url).searchParams.get("download") !== "1");
}
