import * as XLSX from "xlsx";

/** Customer / supplier master upload + download (same columns both ways). */
export type PartyKind = "customer" | "supplier";

export interface PartyRecord {
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  gstin?: string;
  pan?: string;
  salesPerson?: string;
  drugLicenceNo?: string;
  notes?: string;
}

export const PARTY_COLUMNS: Record<PartyKind, { header: string; key: keyof PartyRecord; width: number }[]> = {
  customer: [
    { header: "Customer Name", key: "name", width: 32 },
    { header: "Contact Person", key: "contactPerson", width: 22 },
    { header: "Email", key: "email", width: 28 },
    { header: "Phone", key: "phone", width: 16 },
    { header: "Address", key: "address", width: 40 },
    { header: "City / Location", key: "city", width: 16 },
    { header: "State", key: "state", width: 16 },
    { header: "Country", key: "country", width: 12 },
    { header: "GSTIN", key: "gstin", width: 17 },
    { header: "PAN", key: "pan", width: 12 },
    { header: "Sales Person", key: "salesPerson", width: 18 },
    { header: "Notes", key: "notes", width: 30 },
  ],
  supplier: [
    { header: "Supplier Name", key: "name", width: 32 },
    { header: "Contact Person", key: "contactPerson", width: 22 },
    { header: "Email", key: "email", width: 28 },
    { header: "Phone", key: "phone", width: 16 },
    { header: "Address", key: "address", width: 40 },
    { header: "City / Location", key: "city", width: 16 },
    { header: "State", key: "state", width: 16 },
    { header: "Country", key: "country", width: 12 },
    { header: "GSTIN", key: "gstin", width: 17 },
    { header: "PAN", key: "pan", width: 12 },
    { header: "Drug / Mfg Licence No.", key: "drugLicenceNo", width: 20 },
    { header: "Notes", key: "notes", width: 30 },
  ],
};

const clean = (v: unknown) => (v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim());

const MATCH: Record<keyof PartyRecord, RegExp> = {
  name: /^(customer|supplier|company|vendor|manufacturer)?\s*name$|^company$|^customer$|^supplier$/,
  contactPerson: /contact person|^contact$/,
  email: /e-?mail/,
  phone: /phone|mobile|contact no/,
  address: /address/,
  city: /city|location/,
  state: /^state/,
  country: /country/,
  gstin: /gstin|gst no|gst number/,
  pan: /^pan/,
  salesPerson: /sales ?person|salesman|sales executive/,
  drugLicenceNo: /licen[cs]e/,
  notes: /notes|remarks/,
};

export function parsePartyWorkbook(buffer: Buffer | ArrayBuffer, kind: PartyKind): { records: PartyRecord[]; errors: string[] } {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" });
  let hi = -1;
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const cells = (rows[i] || []).map((c) => clean(c).toLowerCase());
    if (cells.some((c) => MATCH.name.test(c))) {
      hi = i;
      break;
    }
  }
  if (hi < 0) return { records: [], errors: [`Header row with "${kind === "customer" ? "Customer" : "Supplier"} Name" not found. Use the template.`] };
  const h = (rows[hi] || []).map((c) => clean(c).toLowerCase());
  const idx = Object.fromEntries(
    (Object.keys(MATCH) as (keyof PartyRecord)[]).map((k) => [k, h.findIndex((c) => MATCH[k].test(c))])
  ) as Record<keyof PartyRecord, number>;
  const errors: string[] = [];
  const records: PartyRecord[] = [];
  rows.slice(hi + 1).forEach((r) => {
    const name = clean(r[idx.name]);
    if (!name) return;
    const rec: PartyRecord = { name };
    for (const k of Object.keys(MATCH) as (keyof PartyRecord)[]) {
      if (k === "name" || idx[k] < 0) continue;
      const v = clean(r[idx[k]]);
      if (v) rec[k] = k === "gstin" || k === "pan" ? v.toUpperCase() : v;
    }
    if (rec.gstin && rec.gstin.length !== 15) errors.push(`"${name}": GSTIN should have 15 characters`);
    records.push(rec);
  });
  return { records, errors };
}

export function buildPartyTemplate(kind: PartyKind): Buffer {
  const cols = PARTY_COLUMNS[kind];
  const example: Record<string, string> =
    kind === "customer"
      ? { name: "Sample Pharma Ltd", contactPerson: "R. Kumar", email: "purchase@samplepharma.com", phone: "+91 98480 12345", address: "Plot 22, IDA Jeedimetla", city: "Hyderabad", state: "Telangana", country: "India", gstin: "36AAAAA0000A1Z5", pan: "AAAAA0000A", salesPerson: "Ravi", notes: "" }
      : { name: "Sample Chem Industries", contactPerson: "S. Rao", email: "sales@samplechem.com", phone: "+91 90000 11111", address: "Survey 12, Pharma City", city: "Visakhapatnam", state: "Andhra Pradesh", country: "India", gstin: "37BBBBB1111B1Z6", pan: "BBBBB1111B", drugLicenceNo: "", notes: "" };
  const ws = XLSX.utils.aoa_to_sheet([cols.map((c) => c.header), cols.map((c) => example[c.key] ?? "")]);
  ws["!cols"] = cols.map((c) => ({ wch: c.width }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, kind === "customer" ? "Customers" : "Suppliers");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
