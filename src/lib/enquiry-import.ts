import * as XLSX from "xlsx";

export const ENQUIRY_SOURCES = ["PHONE", "EMAIL", "WHATSAPP", "WALK_IN", "EXHIBITION", "REFERENCE", "WEBSITE", "OTHER"];
export const ENQUIRY_STATUSES = ["NEW", "IN_PROGRESS", "AWAITING_CUSTOMER", "QUOTATION_SENT", "WON", "LOST", "CLOSED"];

export interface EnquiryRecord {
  date?: Date;
  contactName: string;
  companyName?: string;
  email?: string;
  phone?: string;
  productOfInterest?: string;
  category?: string;
  requestedQuantity?: number;
  unit?: string;
  source?: string;
  status?: string;
  assignedToName?: string;
  message?: string;
}

const clean = (v: unknown) => (v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim());

function toDate(v: unknown): Date | undefined {
  if (v instanceof Date && !isNaN(v.getTime())) return v;
  if (typeof v === "number") {
    const d = XLSX.SSF.parse_date_code(v);
    if (d) return new Date(Date.UTC(d.y, d.m - 1, d.d));
  }
  const s = clean(v);
  if (!s) return undefined;
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/); // dd/mm/yyyy
  if (m) {
    const y = Number(m[3].length === 2 ? `20${m[3]}` : m[3]);
    return new Date(Date.UTC(y, Number(m[2]) - 1, Number(m[1])));
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? undefined : d;
}

function normaliseSource(v: string) {
  const t = v.toUpperCase().replace(/[\s-]+/g, "_");
  return ENQUIRY_SOURCES.includes(t) ? t : v ? "OTHER" : "OTHER";
}
function normaliseStatus(v: string) {
  const t = v.toUpperCase().replace(/[\s-]+/g, "_");
  return ENQUIRY_STATUSES.includes(t) ? t : "NEW";
}

/** Reads the first sheet of an enquiry upload (template columns, any order). */
export function parseEnquiryWorkbook(buffer: Buffer | ArrayBuffer): { records: EnquiryRecord[]; errors: string[] } {
  const wb = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" });
  const errors: string[] = [];
  let hi = -1;
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    if ((rows[i] || []).some((c) => /contact name/i.test(clean(c)))) {
      hi = i;
      break;
    }
  }
  if (hi < 0) return { records: [], errors: ['Header row with "Contact Name" not found. Use the enquiry template.'] };
  const h = (rows[hi] || []).map((c) => clean(c).toLowerCase());
  const col = (...re: RegExp[]) => h.findIndex((x) => re.some((r) => r.test(x)));
  const ci = {
    date: col(/^date|enquiry date/),
    contact: col(/contact name/),
    company: col(/company/),
    email: col(/e-?mail/),
    phone: col(/phone|mobile/),
    product: col(/product/),
    category: col(/category/),
    qty: col(/qty|quantity/),
    unit: col(/^unit|uom/),
    source: col(/source/),
    status: col(/status/),
    assigned: col(/assigned/),
    message: col(/message|requirement|remarks/),
  };
  const get = (r: unknown[], k: number) => (k >= 0 ? clean(r[k]) : "");
  const records: EnquiryRecord[] = [];
  rows.slice(hi + 1).forEach((r, i) => {
    const contactName = get(r, ci.contact);
    if (!contactName) return;
    const phone = get(r, ci.phone);
    const email = get(r, ci.email);
    if (!phone && !email) {
      errors.push(`Row ${hi + i + 2}: "${contactName}" has no phone or email, skipped`);
      return;
    }
    const qty = Number(get(r, ci.qty));
    records.push({
      date: ci.date >= 0 ? toDate(r[ci.date]) : undefined,
      contactName,
      companyName: get(r, ci.company) || undefined,
      email: email || undefined,
      phone: phone || undefined,
      productOfInterest: get(r, ci.product) || undefined,
      category: get(r, ci.category) || undefined,
      requestedQuantity: isNaN(qty) || !qty ? undefined : qty,
      unit: get(r, ci.unit) || undefined,
      source: normaliseSource(get(r, ci.source)),
      status: normaliseStatus(get(r, ci.status)),
      assignedToName: get(r, ci.assigned) || undefined,
      message: get(r, ci.message) || undefined,
    });
  });
  return { records, errors };
}

export function buildEnquiryTemplate(): Buffer {
  const rows = [
    ["Date (dd/mm/yyyy)", "Contact Name", "Company", "Email", "Phone", "Product of Interest", "Category", "Quantity", "Unit", "Source", "Status", "Assigned To", "Requirement / Message"],
    ["19/11/2026", "Dr. Ramesh Kumar", "Sample Pharma Ltd", "purchase@samplepharma.com", "+91 98480 12345", "Atorvastatin Calcium", "APIs", 50, "KG", "Phone", "New", "Ravi", "Need COA and price for 50 kg, IP grade"],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [14, 22, 26, 28, 16, 30, 16, 9, 6, 12, 12, 16, 44].map((wch) => ({ wch }));
  const notes = XLSX.utils.aoa_to_sheet([
    ["Column", "Notes"],
    ["Contact Name", "Required"],
    ["Email / Phone", "At least one is required"],
    ["Source", ENQUIRY_SOURCES.join(", ")],
    ["Status", ENQUIRY_STATUSES.join(", ")],
    ["Date", "Optional; today if empty"],
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Enquiries");
  XLSX.utils.book_append_sheet(wb, notes, "Notes");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
