import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { generateDocumentNumber } from "@/lib/document-number";
import { createAuditLog } from "@/lib/audit";
import { parseGrnInput, grnSearchWhere, GrnInput } from "@/lib/grn-input";
import { postGrnStock, poSupplierId } from "@/lib/doc-stock";
import { syncPoReceiptStatus } from "@/lib/po-data";

export async function GET(request: Request) {
  const user = await requireModule(request, "grn");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("search") || "").trim();
    const status = searchParams.get("qcStatus") || "";

    const grns = await prisma.goodsReceiptNote.findMany({
      where: { ...grnSearchWhere(q), ...(status ? { qcStatus: status } : {}) },
      orderBy: { receiptDate: "desc" },
      include: { items: { orderBy: { id: "asc" } } },
    });
    return NextResponse.json({ success: true, grns });
  } catch (error: unknown) {
    console.error("GRN GET error:", error);
    return NextResponse.json({ error: "Failed to fetch GRNs" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await requireModule(request, "grn", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = (await request.json()) as GrnInput;
    const { errors, data, items } = parseGrnInput(body);
    if (errors.length) return NextResponse.json({ error: errors.join(". ") }, { status: 400 });

    const grn = await prisma.$transaction(async (tx) => {
      const grnNumber = await generateDocumentNumber("GRN", tx);
      const created = await tx.goodsReceiptNote.create({
        data: {
          ...data,
          supplierId: await poSupplierId(tx, data.purchaseOrderId),
          grnNumber,
          status: "VERIFIED",
          receivedByUserId: user.id,
          items: { create: items },
        },
        include: { items: { orderBy: { id: "asc" } } },
      });
      await postGrnStock(tx, created.id, user.id);
      return created;
    });
    const grnNumber = grn.grnNumber;
    if (data.purchaseOrderId) await syncPoReceiptStatus(data.purchaseOrderId);

    await createAuditLog({
      entityType: "GRN",
      entityId: grn.id,
      action: "CREATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { grnNumber, supplierName: data.supplierName, itemsCount: items.length },
    });

    return NextResponse.json({ success: true, grn });
  } catch (error: unknown) {
    console.error("GRN POST error:", error);
    return NextResponse.json({ error: "Failed to create GRN" }, { status: 500 });
  }
}
