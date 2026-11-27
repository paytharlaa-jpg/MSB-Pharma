import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { generateDocumentNumber } from "@/lib/document-number";
import { createAuditLog } from "@/lib/audit";
import { proformaPayload, proformaDraftFromQuotation, PROFORMA_INCLUDE } from "@/lib/proforma-data";

export async function GET(request: Request) {
  const user = await requireModule(request, "proformas");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { searchParams } = new URL(request.url);
  // ?fromQuotation=<id> returns a pre-filled draft for the form
  const fromQuotation = searchParams.get("fromQuotation");
  if (fromQuotation) {
    const draft = await proformaDraftFromQuotation(fromQuotation);
    if (!draft) return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
    return NextResponse.json({ success: true, draft });
  }
  const q = searchParams.get("q")?.trim();
  const status = searchParams.get("status");
  const where: Record<string, unknown> = {};
  if (status && status !== "ALL") where.status = status;
  if (q) where.OR = [{ proformaNumber: { contains: q, mode: "insensitive" } }, { buyerName: { contains: q, mode: "insensitive" } }, { enquiryRef: { contains: q, mode: "insensitive" } }];
  const proformas = await prisma.proformaInvoice.findMany({ where, orderBy: { createdAt: "desc" }, include: PROFORMA_INCLUDE });
  return NextResponse.json({ success: true, proformas });
}

export async function POST(request: Request) {
  const user = await requireModule(request, "proformas", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await request.json();
    const { header, items } = await proformaPayload(body);
    if (!header.buyerName) return NextResponse.json({ error: "Buyer name is required" }, { status: 400 });
    if (!items.length) return NextResponse.json({ error: "Add at least one product with a quantity" }, { status: 400 });
    const proforma = await prisma.$transaction(async (tx) => {
      const proformaNumber = await generateDocumentNumber("PI", tx);
      const created = await tx.proformaInvoice.create({
        data: { ...header, proformaNumber, status: "ISSUED", createdByUserId: user.id, items: { create: items } },
      });
      // A quotation that has been turned into a proforma counts as accepted
      if (header.quotationId) {
        await tx.quotation.updateMany({ where: { id: header.quotationId, status: { in: ["DRAFT", "SENT"] } }, data: { status: "ACCEPTED" } });
      }
      return created;
    });
    await createAuditLog({
      entityType: "PROFORMA",
      entityId: proforma.id,
      action: "CREATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { proformaNumber: proforma.proformaNumber, buyer: proforma.buyerName, grandTotal: proforma.grandTotal },
    });
    return NextResponse.json({ success: true, proforma });
  } catch (error) {
    console.error("Proforma POST error:", error);
    return NextResponse.json({ error: "Failed to create proforma invoice" }, { status: 500 });
  }
}
