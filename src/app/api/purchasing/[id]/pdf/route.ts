import { NextResponse } from "next/server";
import { requireModule } from "@/lib/auth";
import { loadPurchaseOrder, poDocData } from "@/lib/po-data";
import { loadCompanyProfile } from "@/lib/invoice-profile-server";
import { renderPurchaseOrder } from "@/lib/doc-renderers";
import { pdfResponse } from "@/lib/doc-totals";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireModule(request, "purchasing");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const po = await loadPurchaseOrder((await params).id);
  if (!po) return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
  const buf = renderPurchaseOrder(poDocData(po), await loadCompanyProfile());
  return pdfResponse(buf, `${po.poNumber}.pdf`, new URL(request.url).searchParams.get("download") !== "1");
}
