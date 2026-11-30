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

/** Category name for comparing: case, apostrophes and singular/plural ignored ("Veterinary API's" = "veterinary api"). */
export function normaliseCategory(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’`]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => (w.length > 2 && w.endsWith("s") ? w.slice(0, -1) : w))
    .join(" ");
}

/** The existing category (from the database) that this text names exactly, if any. */
export function matchExistingCategory(text: string, known: string[]): string | null {
  const n = normaliseCategory(text);
  if (!n) return null;
  return known.find((k) => normaliseCategory(k) === n) ?? null;
}

/**
 * Keyword guess used ONLY for the sheet names of the client's original catalogue workbook
 * ("API List", "Intermediate", "SPECIALTY CHEMICALS"…). Never used when the text names an existing category.
 */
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
function parseTemplate(rows: Row[], hi: number, errors: string[], opts: ParseOptions): ImportedProduct[] {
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
    const text = ci.category >= 0 ? clean(r[ci.category]) : "";
    const cat = opts.forceCategory || matchExistingCategory(text, opts.known);
    if (!cat) {
      errors.push(
        text
          ? `Row ${hi + i + 2}: category "${text}" does not exist for "${name}" – create it under Categories first, or choose a category for the whole file`
          : `Row ${hi + i + 2}: no category for "${name}" – fill the Category column, or choose a category for the whole file`
      );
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
function parseCatalogueSheet(sheetName: string, rows: Row[], errors: string[], category: string, layout: string): ImportedProduct[] {
  const out: ImportedProduct[] = [];

  if (layout === "Specialty Chemicals") {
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

  if (layout === "Pellets") {
    const hi = headerIndex(rows, (c) => c.some((x) => /brand name/.test(x)));
    rows.slice(hi + 1).forEach((r) => {
      const name = clean(r[0]);
      if (name && !isRequestCell(name)) out.push({ category, name, strength: clean(r[1]) || undefined });
    });
    return out;
  }

  if (layout === "Excipients" || layout === "Impurities") {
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

  if (layout === "Intermediates") {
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

  // APIs and any other category: Sr. No. | Product Name | CAS Number | Grade / Pharmacopoeia | (IH-)DMF | Therapeutic Category / Use
  const hi = headerIndex(rows, (c) => c.some((x) => /product name/.test(x)));
  if (hi < 0) {
    errors.push(`Sheet "${sheetName}": header row not found`);
    return out;
  }
  const h = (rows[hi] || []).map((c) => clean(c).toLowerCase());
  const ci = { name: col(h, /product name/), dmf: col(h, /dmf/), grade: col(h, /grade|pharmacop/), thera: col(h, /therapeutic|end use|^use$/), cas: col(h, /cas/) };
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

export interface ParseOptions {
  /** Names of the categories that exist in the database (including ones the admin created). */
  known: string[];
  /** Put every product in this existing category, whatever the file says. */
  forceCategory?: string | null;
}

/** Title above the header row (e.g. "Veterinary API") naming an existing category. */
function titleCategory(rows: Row[], known: string[]): string | null {
  const hi = headerIndex(rows, (c) => c.some((x) => /product name|chemical name|intermediate name|brand name/.test(x)));
  for (let i = 0; i < Math.max(hi, 0); i++) {
    for (const cell of rows[i] || []) {
      const hit = matchExistingCategory(clean(cell), known);
      if (hit) return hit;
    }
  }
  return null;
}

export function parseProductWorkbook(buffer: ArrayBuffer | Buffer, opts: ParseOptions): { products: ImportedProduct[]; errors: string[] } {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const errors: string[] = [];
  const products: ImportedProduct[] = [];
  for (const sheetName of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<Row>(wb.Sheets[sheetName], { header: 1, defval: "" });
    if (!rows.some((r) => (r || []).some((c) => clean(c)))) continue; // empty sheet

    // 1. Exact category: chosen for the whole file, or named by the sheet / the title above the table
    const exact = opts.forceCategory || matchExistingCategory(sheetName, opts.known) || titleCategory(rows, opts.known);
    // (The original catalogue workbook's sheets - APIs, Intermediate, Excipients, Impurities,
    // SPECIALTY CHEMICALS, Pellets - match the existing categories exactly, so no keyword guessing is needed.)
    const guessed: string | null = null;

    const tmplHeader = headerIndex(rows, (c) => c.some((x) => /^category/.test(x)) && c.some((x) => /product name|chemical name/.test(x)) && c.length >= 2);
    const isTemplate = tmplHeader >= 0 && !exact && !guessed;
    if (isTemplate) {
      products.push(...parseTemplate(rows, tmplHeader, errors, opts));
      continue;
    }
    const category = exact || guessed;
    if (!category) {
      errors.push(`Sheet "${sheetName}": category not recognised – name the sheet after an existing category, add a Category column, or choose a category for the whole file`);
      continue;
    }
    // Special column layouts exist only for the original six categories; anything else uses the API layout
    const layout = CATEGORY_DEFS.some((d) => d.name === category) ? category : "APIs";
    products.push(...parseCatalogueSheet(sheetName, rows, errors, category, layout));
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
