import * as XLSX from "xlsx";

/**
 * Reads product lists for bulk upload. Two layouts are understood:
 *  1. The client's catalogue workbook: one sheet per category (APIs, Intermediate, Excipients,
 *     Impurities, SPECIALTY CHEMICALS, Pellets), each with its own columns.
 *  2. The simple upload template (one sheet): Category | Product Name | CAS Number | Grade |
 *     Therapeutic Category / End Use | Sub-Category | Strength | IH-DMF | UOM
 */

export interface ImportedProduct {
  category: string; // canonical category name
  name: string;
  casNumber?: string;
  grade?: string;
  therapeuticCategory?: string;
  subCategory?: string;
  strength?: string;
  ihDmf?: string;
  unitOfMeasurement?: string;
}

export const CATEGORY_DEFS = [
  { name: "APIs", slug: "apis", prefix: "API", description: "Active pharmaceutical ingredients for human and veterinary formulations." },
  { name: "Intermediates", slug: "intermediates", prefix: "INT", description: "Key starting materials and intermediates for API synthesis." },
  { name: "Excipients", slug: "excipients", prefix: "EXC", description: "Pharmaceutical excipients, antioxidants and functional ingredients." },
  { name: "Impurities", slug: "impurities", prefix: "IMP", description: "Impurity and reference standards for analytical development and QC." },
  { name: "Specialty Chemicals", slug: "specialty-chemicals", prefix: "SPC", description: "Specialty, fine and industrial chemicals and solvents." },
  { name: "Pellets", slug: "pellets", prefix: "PEL", description: "Drug-loaded pellets in standard strengths." },
];

const clean = (v: unknown) => (v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim());
const isRequestCell = (v: string) => /^request enquiry$/i.test(v);

/** Maps a sheet name or category text to one of the canonical categories. */
export function canonicalCategory(text: string): string | null {
  const t = text.toLowerCase();
  if (/pellet/.test(t)) return "Pellets";
  if (/impurit/.test(t)) return "Impurities";
  if (/excipient/.test(t)) return "Excipients";
  if (/intermediate/.test(t)) return "Intermediates";
  if (/specialty|speciality|chemical|solvent/.test(t)) return "Specialty Chemicals";
  if (/\bapi|active pharma/.test(t)) return "APIs";
  const exact = CATEGORY_DEFS.find((c) => c.name.toLowerCase() === t || c.slug === t);
  return exact ? exact.name : null;
}

type Row = unknown[];

function headerIndex(rows: Row[], test: (cells: string[]) => boolean): number {
  for (let i = 0; i < Math.min(rows.length, 8); i++) {
    const cells = (rows[i] || []).map((c) => clean(c).toLowerCase());
    if (test(cells)) return i;
  }
  return -1;
}

function col(cells: string[], ...names: RegExp[]): number {
  return cells.findIndex((c) => names.some((n) => n.test(c)));
}

/** Simple template layout (also accepts the downloaded product list). */
function parseTemplate(rows: Row[], hi: number, errors: string[]): ImportedProduct[] {
  const h = (rows[hi] || []).map((c) => clean(c).toLowerCase());
  const ci = {
    category: col(h, /^category/),
    name: col(h, /product name|chemical name|^name$/),
    cas: col(h, /cas/),
    grade: col(h, /grade/),
    thera: col(h, /therapeutic|end use/),
    sub: col(h, /sub.?category|group/),
    strength: col(h, /strength|percent/),
    dmf: col(h, /ih.?dmf|dmf/),
    uom: col(h, /uom|unit/),
  };
  const out: ImportedProduct[] = [];
  rows.slice(hi + 1).forEach((r, i) => {
    const name = clean(r[ci.name]);
    if (!name) return;
    const cat = canonicalCategory(clean(r[ci.category]));
    if (!cat) {
      errors.push(`Row ${hi + i + 2}: unknown category "${clean(r[ci.category])}" for "${name}"`);
      return;
    }
    const get = (k: number) => (k >= 0 ? clean(r[k]) || undefined : undefined);
    out.push({
      category: cat,
      name,
      casNumber: get(ci.cas),
      grade: get(ci.grade),
      therapeuticCategory: get(ci.thera),
      subCategory: get(ci.sub),
      strength: get(ci.strength),
      ihDmf: get(ci.dmf),
      unitOfMeasurement: get(ci.uom),
    });
  });
  return out;
}

/** One sheet of the client's catalogue workbook. */
function parseCatalogueSheet(sheetName: string, rows: Row[], errors: string[]): ImportedProduct[] {
  const category = canonicalCategory(sheetName);
  if (!category) return [];
  const out: ImportedProduct[] = [];

  if (category === "Specialty Chemicals") {
    // Three side-by-side column groups: SL.No | Chemical Name | Request Enquiry
    const hi = headerIndex(rows, (c) => c.some((x) => /chemical name/.test(x)));
    const h = (rows[hi] || []).map((c) => clean(c).toLowerCase());
    const nameCols = h.map((c, i) => (/chemical name/.test(c) ? i : -1)).filter((i) => i >= 0);
    const items: { sl: number; name: string }[] = [];
    rows.slice(hi + 1).forEach((r) => {
      nameCols.forEach((nc) => {
        const name = clean(r[nc]);
        const sl = Number(clean(r[nc - 1]));
        if (name && !isRequestCell(name)) items.push({ sl: isNaN(sl) ? 9999 : sl, name });
      });
    });
    items.sort((a, b) => a.sl - b.sl).forEach((it) => out.push({ category, name: it.name }));
    return out;
  }

  if (category === "Pellets") {
    const hi = headerIndex(rows, (c) => c.some((x) => /brand name/.test(x)));
    rows.slice(hi + 1).forEach((r) => {
      const name = clean(r[0]);
      if (name && !isRequestCell(name)) out.push({ category, name, strength: clean(r[1]) || undefined });
    });
    return out;
  }

  if (category === "Excipients" || category === "Impurities") {
    // Category | Product Name | CAS Number (category carried down until it changes)
    const hi = headerIndex(rows, (c) => c.some((x) => /product name/.test(x)));
    const h = (rows[hi] || []).map((c) => clean(c).toLowerCase());
    const ci = { group: col(h, /^category/), name: col(h, /product name/), cas: col(h, /cas/) };
    let group = "";
    rows.slice(hi + 1).forEach((r) => {
      const g = clean(r[ci.group]);
      if (g) group = g;
      const name = clean(r[ci.name]);
      if (name && !isRequestCell(name)) out.push({ category, name, casNumber: clean(r[ci.cas]) || undefined, subCategory: group || undefined });
    });
    return out;
  }

  if (category === "Intermediates") {
    const hi = headerIndex(rows, (c) => c.some((x) => /intermediate name/.test(x)));
    const h = (rows[hi] || []).map((c) => clean(c).toLowerCase());
    const ci = { name: col(h, /intermediate name/), cas: col(h, /cas/), use: col(h, /api name|end use/) };
    rows.slice(hi + 1).forEach((r) => {
      const name = clean(r[ci.name]);
      if (name && !isRequestCell(name))
        out.push({ category, name, casNumber: clean(r[ci.cas]) || undefined, therapeuticCategory: clean(r[ci.use]) || undefined });
    });
    return out;
  }

  // APIs: Sr. No. | Product Name | IH-DMF | Grade | Therapeutic Category | CAS Number
  const hi = headerIndex(rows, (c) => c.some((x) => /product name/.test(x)));
  if (hi < 0) {
    errors.push(`Sheet "${sheetName}": header row not found`);
    return out;
  }
  const h = (rows[hi] || []).map((c) => clean(c).toLowerCase());
  const ci = { name: col(h, /product name/), dmf: col(h, /ih.?dmf/), grade: col(h, /grade/), thera: col(h, /therapeutic/), cas: col(h, /cas/) };
  rows.slice(hi + 1).forEach((r) => {
    const name = clean(r[ci.name]);
    if (!name || isRequestCell(name)) return;
    const dmf = ci.dmf >= 0 ? clean(r[ci.dmf]) : "";
    out.push({
      category,
      name,
      ihDmf: dmf ? (/^[√✓✔yY]/.test(dmf) ? "Yes" : dmf) : undefined,
      grade: ci.grade >= 0 ? clean(r[ci.grade]) || undefined : undefined,
      therapeuticCategory: ci.thera >= 0 ? clean(r[ci.thera]) || undefined : undefined,
      casNumber: ci.cas >= 0 ? clean(r[ci.cas]) || undefined : undefined,
    });
  });
  return out;
}

export function parseProductWorkbook(buffer: ArrayBuffer | Buffer): { products: ImportedProduct[]; errors: string[] } {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const errors: string[] = [];
  const products: ImportedProduct[] = [];
  for (const sheetName of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<Row>(wb.Sheets[sheetName], { header: 1, defval: "" });
    const tmplHeader = headerIndex(rows, (c) => c.some((x) => /^category/.test(x)) && c.some((x) => /product name|chemical name/.test(x)) && c.length >= 2);
    const isTemplate = tmplHeader >= 0 && !canonicalCategory(sheetName);
    products.push(...(isTemplate ? parseTemplate(rows, tmplHeader, errors) : parseCatalogueSheet(sheetName, rows, errors)));
  }
  return { products, errors };
}

/** Upload template (one example row per category). */
export function buildProductTemplate(): Buffer {
  const rows = [
    ["Category", "Product Name", "CAS Number", "Grade", "Therapeutic Category / End Use", "Sub-Category", "Strength", "IH-DMF", "UOM"],
    ["APIs", "Atorvastatin Calcium", "344423-98-9", "IP/BP/USP", "Cardiovascular", "", "", "Yes", "KG"],
    ["Intermediates", "4-(Chloromethyl)-5-methyl-1,3-dioxol-2-one", "80841-78-7", "", "Olmesartan", "", "", "", "KG"],
    ["Excipients", "Sodium ascorbate", "134-03-2", "", "", "Antioxidants", "", "", "KG"],
    ["Impurities", "Calcitriol", "32222-06-3", "", "", "Vitamin D3 Impurities", "", "", "MG"],
    ["Specialty Chemicals", "Propionic Acid", "", "", "", "", "", "", "KG"],
    ["Pellets", "OMEPRAZOLE", "", "", "", "", "7.5%, 8.5%", "", "KG"],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [{ wch: 20 }, { wch: 44 }, { wch: 14 }, { wch: 14 }, { wch: 30 }, { wch: 24 }, { wch: 14 }, { wch: 8 }, { wch: 6 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Products");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
