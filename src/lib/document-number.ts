import { prisma } from "./db";

export type DocType = "ENQ" | "PO" | "GRN" | "QTN" | "INV" | "DC" | "PI" | "EXP" | "PL" | "SR";

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/**
 * Returns the Indian financial year string (e.g., "2026-27") for a given date.
 */
export function getFinancialYear(date: Date = new Date()): string {
  const month = date.getMonth(); // 0-indexed: April is 3
  const year = date.getFullYear();
  if (month >= 3) {
    // April or later
    const nextYearShort = String((year + 1) % 100).padStart(2, "0");
    return `${year}-${nextYearShort}`;
  } else {
    // Jan - Mar
    const prevYear = year - 1;
    const yearShort = String(year % 100).padStart(2, "0");
    return `${prevYear}-${yearShort}`;
  }
}

/**
 * Concurrency-safe document number generator.
 * Uses atomic upsert and sequence increment within a Prisma transaction.
 */
export async function generateDocumentNumber(docType: DocType, client?: Tx): Promise<string> {
  const financialYear = getFinancialYear();
  const fyShort = financialYear.replace("20", ""); // e.g. "26-27"
  // GRN follows the client GRN report ("MSB/GRN/2026-27/NNN"); invoices follow the Sales Register
  // ("MSB/D/26-27/NNN", 15 characters) which keeps them within GST's 16-character invoice number limit.
  // Client formats: GRN / PO / PI / PL / SR use the full year ("MSB/PO/2026-27/NNN").
  // Tax and export invoices must stay within GST's 16-character limit: "MSB/D/26-27/NNN", "MSB/E/26-27/NNN".
  const fullYear = ["GRN", "PO", "PI", "PL", "SR"];
  const defaultPrefix =
    docType === "INV"
      ? `MSB/D/${fyShort}/`
      : docType === "EXP"
        ? `MSB/E/${fyShort}/`
        : fullYear.includes(docType)
          ? `MSB/${docType}/${financialYear}/`
          : `MSB/${docType}/${fyShort}/`;

  const run = async (tx: Tx) => {
    // Find or create sequence
    const existing = await tx.documentSequence.findUnique({
      where: {
        docType_financialYear: {
          docType,
          financialYear,
        },
      },
    });

    if (!existing) {
      const created = await tx.documentSequence.create({
        data: {
          docType,
          financialYear,
          lastSequence: 1,
          prefix: defaultPrefix,
        },
      });
      return { seq: 1, prefix: defaultPrefix };
    } else {
      const updated = await tx.documentSequence.update({
        where: { id: existing.id },
        data: {
          lastSequence: { increment: 1 },
        },
      });
      return { seq: updated.lastSequence, prefix: defaultPrefix };
    }
  };
  // Join the caller's transaction when given (SQLite allows one writer at a time)
  const updatedSequence = client ? await run(client) : await prisma.$transaction(run);

  const formattedNumber = `${updatedSequence.prefix}${String(updatedSequence.seq).padStart(3, "0")}`;
  return formattedNumber;
}
