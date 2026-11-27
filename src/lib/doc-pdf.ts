import jsPDF from "jspdf";
import { InvoiceProfile } from "./invoice-profile";
import { loadLogo } from "./grn-pdf";

/**
 * Shared renderer for the client's document formats (Quotation, Proforma Invoice, Purchase Order,
 * Export Invoice, Packing List, Sales Return Note). A4 portrait in points; geometry, colours and
 * type sizes follow the supplied PDFs.
 */

export type RGB = [number, number, number];
export const BLUE: RGB = [31, 79, 163];
export const GREEN: RGB = [61, 154, 31];
export const TINT: RGB = [232, 240, 251];
const GREY: RGB = [112, 112, 112];
const LINE: RGB = [150, 160, 175];
export const L = 28;
export const R = 567;
const BOTTOM = 808;

export const TAGLINE = "Quality Products, Global Supply  |  APIs · Pharma Raw Materials · Chemicals · Impurity Standards · Excipients";

export const money = (n: number | null | undefined) =>
  Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const qty = (n: number | null | undefined) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });
export const dmy = (d: Date | string | null | undefined) => {
  if (!d) return "";
  const x = new Date(d);
  if (isNaN(x.getTime())) return "";
  return `${String(x.getUTCDate()).padStart(2, "0")}/${String(x.getUTCMonth() + 1).padStart(2, "0")}/${x.getUTCFullYear()}`;
};
export const my = (d: Date | string | null | undefined) => {
  if (!d) return "";
  const x = new Date(d);
  return isNaN(x.getTime()) ? "" : `${String(x.getUTCMonth() + 1).padStart(2, "0")}/${x.getUTCFullYear()}`;
};
const blank = (v: string | null | undefined, n = 14) => (v && v.trim() ? v.trim() : "_".repeat(n));

export interface Line {
  label?: string;
  text?: string;
  bold?: boolean;
  size?: number;
}

export class DocPdf {
  doc: jsPDF;
  page = 1;
  y = 0;
  constructor(public profile: InvoiceProfile, public email: string) {
    this.doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  }

  private font(bold = false, size = 8, color: RGB = [0, 0, 0], italic = false) {
    this.doc.setFont("helvetica", bold ? "bold" : italic ? "italic" : "normal");
    this.doc.setFontSize(size);
    this.doc.setTextColor(...color);
  }

  text(s: string, x: number, y: number, o: { bold?: boolean; size?: number; color?: RGB; italic?: boolean; align?: "left" | "center" | "right" } = {}) {
    this.font(o.bold, o.size ?? 8, o.color, o.italic);
    this.doc.text(s, x, y, { align: o.align ?? "left" });
  }

  width(s: string, bold = false, size = 8) {
    this.font(bold, size);
    return this.doc.getTextWidth(s);
  }

  wrap(s: string, w: number, bold = false, size = 8): string[] {
    this.font(bold, size);
    return this.doc.splitTextToSize(s || "", w) as string[];
  }

  rect(x1: number, y1: number, x2: number, y2: number, fill?: RGB) {
    if (fill) {
      this.doc.setFillColor(...fill);
      this.doc.rect(x1, y1, x2 - x1, y2 - y1, "F");
    }
    this.doc.setDrawColor(...LINE);
    this.doc.setLineWidth(0.6);
    this.doc.rect(x1, y1, x2 - x1, y2 - y1, "S");
  }

  /** Letterhead + title. */
  header(title: string, subtitle: string) {
    const p = this.profile;
    const logo = loadLogo();
    if (logo) this.doc.addImage(logo, "PNG", L, 22, 62, 62);
    this.font(true, 22, BLUE);
    this.doc.text("MSB ", 98, 50);
    const w = this.doc.getTextWidth("MSB ");
    this.font(true, 22, GREEN);
    this.doc.text("PHARMACHEM", 98 + w, 50);
    this.text(TAGLINE, 98, 61, { italic: true, size: 7.2, color: GREY });
    this.text(p.address, 98, 72, { size: 8.3 });
    this.text(`Mobile: ${p.phone}   |   Email: ${this.email}`, 98, 82, { size: 8.3 });
    this.doc.setDrawColor(...BLUE);
    this.doc.setLineWidth(1.4);
    this.doc.line(L, 92, R, 92);
    this.text(title, (L + R) / 2, 110, { bold: true, size: 15, color: BLUE, align: "center" });
    if (subtitle) this.text(subtitle, (L + R) / 2, 119.5, { italic: true, size: 7.2, color: GREY, align: "center" });
    this.y = 125;
  }

  footer() {
    this.text(`MSB Pharmachem  ·  Quality · Reliability · Trust  ·  ${this.email}  ·  Page ${this.page}`, (L + R) / 2, 822, { size: 6.8, color: GREY, align: "center" });
  }

  newPage() {
    this.footer();
    this.doc.addPage();
    this.page++;
    this.y = 36;
  }

  ensure(h: number) {
    if (this.y + h > BOTTOM) this.newPage();
  }

  /** Lines inside a box, from (x, top); returns the height used. */
  private lines(lines: Line[], x: number, top: number, w: number): number {
    let yy = top;
    for (const ln of lines) {
      const size = ln.size ?? 7.9;
      if (ln.label !== undefined) {
        const lw = this.width(ln.label + " ", true, size);
        const val = ln.text && ln.text.trim() ? ln.text : "";
        const wrapped = this.wrap(val || "_".repeat(12), Math.max(40, w - lw), false, size);
        this.text(ln.label, x, yy, { bold: true, size });
        wrapped.forEach((t, i) => this.text(t, x + lw, yy + i * (size + 2.2), { size, color: val ? [0, 0, 0] : GREY }));
        yy += wrapped.length * (size + 2.2);
      } else {
        const wrapped = this.wrap(ln.text || "", w, !!ln.bold, size);
        wrapped.forEach((t, i) => this.text(t, x, yy + i * (size + 2.2), { bold: ln.bold, size }));
        yy += wrapped.length * (size + 2.2);
      }
    }
    return yy - top;
  }

  private linesHeight(lines: Line[], w: number): number {
    let h = 0;
    for (const ln of lines) {
      const size = ln.size ?? 7.9;
      if (ln.label !== undefined) {
        const lw = this.width(ln.label + " ", true, size);
        h += this.wrap(ln.text || "_".repeat(12), Math.max(40, w - lw), false, size).length * (size + 2.2);
      } else h += this.wrap(ln.text || "", w, !!ln.bold, size).length * (size + 2.2);
    }
    return h;
  }

  /** Two side-by-side boxes (left / right), each with an optional blue heading. */
  twoBoxes(left: { heading?: string; lines: Line[] }, right: { heading?: string; lines: Line[] }, split = 297) {
    const pad = 5;
    const lw = split - L - pad * 2;
    const rw = R - split - pad * 2;
    const hHead = (b: { heading?: string }) => (b.heading ? 11 : 0);
    const h = Math.max(hHead(left) + this.linesHeight(left.lines, lw), hHead(right) + this.linesHeight(right.lines, rw)) + 10;
    this.ensure(h + 6);
    const top = this.y;
    this.rect(L, top, split, top + h);
    this.rect(split, top, R, top + h);
    let ly = top + 9;
    if (left.heading) {
      this.text(left.heading, L + pad, ly, { bold: true, size: 7.3, color: BLUE });
      ly += 11;
    }
    this.lines(left.lines, L + pad, ly, lw);
    let ry = top + 9;
    if (right.heading) {
      this.text(right.heading, split + pad, ry, { bold: true, size: 7.3, color: BLUE });
      ry += 11;
    }
    this.lines(right.lines, split + pad, ry, rw);
    this.y = top + h + 4;
  }

  /** A row of equal cells, each with a small blue heading and a value. */
  strip(cells: { heading: string; value: string }[]) {
    const w = (R - L) / cells.length;
    const vh = Math.max(...cells.map((c) => this.wrap(c.value || "", w - 8, false, 7.4).length)) * 9.4;
    const h = 13 + vh + 5;
    this.ensure(h + 6);
    const top = this.y;
    cells.forEach((c, i) => {
      const x = L + i * w;
      this.rect(x, top, x + w, top + h);
      this.text(c.heading, x + 4, top + 9, { bold: true, size: 7.3, color: BLUE });
      this.wrap(c.value || "", w - 8, false, 7.4).forEach((t, j) => this.text(t, x + 4, top + 18.5 + j * 9.4, { size: 7.4 }));
    });
    this.y = top + h + 4;
  }

  /** Full-width box with a heading and free text / labelled lines. */
  box(heading: string, lines: Line[], opts: { headingBar?: RGB } = {}) {
    const pad = 5;
    const w = R - L - pad * 2;
    const bar = opts.headingBar ? 14 : 11;
    const h = bar + this.linesHeight(lines, w) + 9;
    this.ensure(h + 6);
    const top = this.y;
    this.rect(L, top, R, top + h);
    if (opts.headingBar) {
      this.doc.setFillColor(...opts.headingBar);
      this.doc.rect(L, top, R - L, 14, "F");
      this.text(heading, L + pad, top + 9.8, { bold: true, size: 7.6, color: [255, 255, 255] });
    } else this.text(heading, L + pad, top + 9, { bold: true, size: 7.3, color: BLUE });
    this.lines(lines, L + pad, top + bar + 8, w);
    this.y = top + h + 4;
  }

  /** Items table with a blue header; rows wrap; continues on new pages with the header repeated. */
  table(cols: { h: string[]; w: number; a?: "left" | "center" | "right" }[], rows: string[][], minRows = 0) {
    const xs = cols.reduce<number[]>((acc, c) => [...acc, acc[acc.length - 1] + c.w], [L]);
    const scale = (R - L) / (xs[xs.length - 1] - L);
    const X = xs.map((x) => L + (x - L) * scale);
    const headH = Math.max(...cols.map((c) => c.h.length)) * 8.4 + 8;
    const drawHead = () => {
      this.doc.setFillColor(...BLUE);
      this.doc.rect(L, this.y, R - L, headH, "F");
      cols.forEach((c, i) => {
        const cx = (X[i] + X[i + 1]) / 2;
        const start = this.y + headH / 2 - ((c.h.length - 1) * 8.4) / 2 + 2.6;
        c.h.forEach((t, j) => this.text(t, cx, start + j * 8.4, { bold: true, size: 7.2, color: [255, 255, 255], align: "center" }));
      });
      this.y += headH;
    };
    this.ensure(headH + 22);
    drawHead();
    const all = [...rows];
    while (all.length < minRows) all.push(cols.map(() => ""));
    all.forEach((row, ri) => {
      const wrapped = row.map((cell, i) => this.wrap(cell, X[i + 1] - X[i] - 6, false, 7.3));
      const h = Math.max(16, Math.max(...wrapped.map((w) => w.length)) * 9 + 7);
      if (this.y + h > BOTTOM) {
        this.newPage();
        drawHead();
      }
      cols.forEach((c, i) => {
        this.rect(X[i], this.y, X[i + 1], this.y + h);
        const a = c.a ?? "left";
        const tx = a === "center" ? (X[i] + X[i + 1]) / 2 : a === "right" ? X[i + 1] - 3 : X[i] + 3;
        wrapped[i].forEach((t, j) => this.text(t, tx, this.y + 11 + j * 9, { size: 7.3, align: a, color: i === 0 && row[0] === String(ri + 1) ? [0, 0, 0] : [0, 0, 0] }));
      });
      this.y += h;
    });
  }

  /** Totals block: label / amount rows on the right; returns the top so a left box can sit beside it. */
  totals(rows: { label: string; value: string; strong?: boolean }[], labelX = 330, gap = 0) {
    const rh = 15;
    this.ensure(rows.length * rh + 6);
    this.y += gap;
    const top = this.y;
    rows.forEach((r) => {
      this.rect(labelX, this.y, R - 86, this.y + rh, r.strong ? TINT : undefined);
      this.rect(R - 86, this.y, R, this.y + rh, r.strong ? TINT : undefined);
      this.text(r.label, R - 90, this.y + 10.2, { bold: true, size: r.strong ? 8 : 7.5, color: r.strong ? BLUE : [0, 0, 0], align: "right" });
      this.text(r.value, R - 4, this.y + 10.2, { bold: !!r.strong, size: r.strong ? 8.2 : 7.5, align: "right" });
      this.y += rh;
    });
    return { top, bottom: this.y };
  }

  /** Left-side box drawn next to an already-drawn totals block. */
  sideBox(top: number, bottom: number, x2: number, lines: Line[]) {
    this.rect(L, top, x2, bottom);
    this.lines(lines, L + 5, top + 11, x2 - L - 10);
  }

  /** Bank details + terms side by side. */
  bankAndTerms(bankLines: Line[], termsTitle: string, terms: string, split = 297) {
    this.twoBoxes(
      { heading: "BANK DETAILS FOR PAYMENT", lines: bankLines },
      {
        heading: termsTitle,
        lines: terms
          .split(/\r?\n/)
          .map((t) => t.trim())
          .filter(Boolean)
          .map((t) => ({ text: t, size: 7 })),
      },
      split
    );
  }

  /** Signature row: n equal boxes (last one "For MSB PHARMACHEM"). */
  signatures(labels: string[], nameLabel = "Name & Date:") {
    const h = 50;
    this.ensure(h + 4);
    const w = (R - L) / labels.length;
    const top = this.y;
    labels.forEach((lab, i) => {
      const x = L + i * w;
      const last = i === labels.length - 1;
      this.rect(x, top, x + w, top + h);
      if (last) {
        this.text(`For ${this.profile.companyName}`, x + w - 5, top + 11, { bold: true, size: 8, color: BLUE, align: "right" });
        this.text("(Stamp & Sign)", x + w / 2, top + 25, { italic: true, size: 6.5, color: GREY, align: "center" });
        this.text(lab, x + w - 5, top + h - 7, { bold: true, size: 7.8, align: "right" });
      } else {
        this.text(lab, x + 5, top + 11, { bold: true, size: 7.3, color: BLUE });
        this.text("(Stamp & Sign)", x + w / 2, top + 25, { italic: true, size: 6.5, color: GREY, align: "center" });
        this.text(`${nameLabel} ____________________`, x + 5, top + h - 7, { size: 7.3 });
      }
    });
    this.y = top + h + 4;
  }

  output(): ArrayBuffer {
    this.footer();
    return this.doc.output("arraybuffer");
  }
}

export function companyLines(p: InvoiceProfile, email: string, opts: { state?: boolean; iec?: boolean; licence?: boolean } = {}): Line[] {
  const addr = p.address;
  const lines: Line[] = [{ text: p.companyName, bold: true, size: 9 }, { text: addr, size: 7.9 }];
  lines.push({ label: "GSTIN:", text: blank(p.gstin) + (opts.state ? "    State & Code: Telangana, 36" : "") });
  lines.push({ label: "PAN:", text: blank(p.pan, 10) + (opts.iec ? `    IEC: ${blank(p.iec, 10)}` : "") });
  if (opts.licence) lines.push({ label: "Drug Licence No.:", text: blank(p.drugLicence, 12) });
  lines.push({ text: `Mobile: ${p.phone}  |  ${email}`, size: 7.6 });
  return lines;
}
