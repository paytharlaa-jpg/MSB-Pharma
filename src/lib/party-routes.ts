import { NextResponse } from "next/server";
import { prisma } from "./db";
import { requireModule, requireAdmin } from "./auth";
import { createAuditLog } from "./audit";
import { buildRegisterWorkbook } from "./register-export";
import { parsePartyWorkbook, buildPartyTemplate, PARTY_COLUMNS, PartyKind } from "./party-import";

const MODULE: Record<PartyKind, string> = { customer: "customers", supplier: "suppliers" };

/** Bulk upload (append; names already present are skipped). */
export async function partyImport(request: Request, kind: PartyKind) {
  const user = await requireModule(request, MODULE[kind], { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose an Excel or CSV file" }, { status: 400 });
    if (file.size > 10 * 1024 * 1024) return NextResponse.json({ error: "File is larger than 10 MB" }, { status: 400 });
    const { records, errors } = parsePartyWorkbook(Buffer.from(await file.arrayBuffer()), kind);
    if (form.get("preview") === "1" || !records.length) {
      return NextResponse.json({ success: true, preview: true, total: records.length, errors, sample: records.slice(0, 8) });
    }
    const model = kind === "customer" ? prisma.customer : prisma.supplier;
    const existing = await (model as typeof prisma.customer).findMany({ select: { name: true } });
    const seen = new Set(existing.map((e) => e.name.toLowerCase()));
    let added = 0;
    let skipped = 0;
    for (const r of records) {
      if (seen.has(r.name.toLowerCase())) {
        skipped++;
        continue;
      }
      seen.add(r.name.toLowerCase());
      const base = {
        name: r.name,
        contactPerson: r.contactPerson ?? null,
        email: r.email ?? null,
        phone: r.phone ?? null,
        address: r.address ?? null,
        city: r.city ?? null,
        state: r.state ?? null,
        country: r.country || "India",
        gstin: r.gstin ?? null,
        pan: r.pan ?? null,
        notes: r.notes ?? null,
      };
      if (kind === "customer") await prisma.customer.create({ data: { ...base, salesPerson: r.salesPerson ?? null } });
      else await prisma.supplier.create({ data: { ...base, drugLicenceNo: r.drugLicenceNo ?? null } });
      added++;
    }
    await createAuditLog({ entityType: kind.toUpperCase(), entityId: "bulk-import", action: "BULK_IMPORT", performedByUserId: user.id, userEmail: user.email, details: { file: file.name, added, skipped } });
    return NextResponse.json({ success: true, added, skipped, errors });
  } catch (error) {
    console.error(`${kind} import error:`, error);
    return NextResponse.json({ error: "Could not read that file. Use the template." }, { status: 400 });
  }
}

/** Full master download: Super Admin only (as requested by the client). */
export async function partyExport(request: Request, kind: PartyKind) {
  const user = await requireAdmin(request);
  if (!user) return NextResponse.json({ error: "Only the Super Admin can download this master" }, { status: 403 });
  const rows =
    kind === "customer"
      ? await prisma.customer.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { invoices: true, quotations: true } } } })
      : await prisma.supplier.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { purchaseOrders: true, goodsReceiptNotes: true } } } });
  const blocked = rows.filter((r) => r.isBlocked).length;
  const extra =
    kind === "customer"
      ? [
          { header: "Quotations", key: "q", width: 10, type: "int" as const },
          { header: "Invoices", key: "i", width: 9, type: "int" as const },
        ]
      : [
          { header: "Purchase Orders", key: "po", width: 10, type: "int" as const },
          { header: "GRNs", key: "grn", width: 8, type: "int" as const },
        ];
  const buf = await buildRegisterWorkbook({
    sheetName: kind === "customer" ? "Customer Master" : "Supplier Master",
    title: kind === "customer" ? "CUSTOMER MASTER" : "SUPPLIER MASTER",
    note: `MSB PHARMACHEM. Generated ${new Date().toLocaleString("en-IN")} by ${user.email}. The first columns match the upload template.`,
    summary: `Total: ${rows.length}   |   Active: ${rows.length - blocked}   |   Blocked: ${blocked}`,
    columns: [
      { header: "Sr", key: "sr", width: 5, type: "int" },
      ...PARTY_COLUMNS[kind].map((c) => ({ header: c.header, key: c.key as string, width: c.width, type: c.key === "address" || c.key === "notes" ? ("longtext" as const) : undefined })),
      { header: "Status", key: "status", width: 10 },
      { header: "Block Reason", key: "blockReason", width: 26 },
      ...extra,
      { header: "Added On", key: "createdAt", width: 11, type: "date" },
    ],
    rows: rows.map((r, i) => {
      const c = r as unknown as Record<string, unknown> & { _count: Record<string, number> };
      return {
        ...c,
        sr: i + 1,
        status: r.isBlocked ? "Blocked" : "Active",
        blockReason: r.blockReason || "",
        q: c._count.quotations,
        i: c._count.invoices,
        po: c._count.purchaseOrders,
        grn: c._count.goodsReceiptNotes,
      };
    }),
    freezeColumns: 2,
  });
  await createAuditLog({ entityType: kind.toUpperCase(), entityId: "export", action: "EXPORT", performedByUserId: user.id, userEmail: user.email, details: { count: rows.length } });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="MSB_${kind === "customer" ? "Customer" : "Supplier"}_Master_${new Date().toISOString().slice(0, 10)}.xlsx"`,
    },
  });
}

export async function partyTemplate(request: Request, kind: PartyKind) {
  const user = await requireModule(request, MODULE[kind]);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return new NextResponse(new Uint8Array(buildPartyTemplate(kind)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="MSB_${kind === "customer" ? "Customer" : "Supplier"}_Upload_Template.xlsx"`,
    },
  });
}
