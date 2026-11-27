import type { Prisma, PrismaClient } from "@prisma/client";
import { generateDocumentNumber } from "./document-number";
import { EnquiryRecord, ENQUIRY_SOURCES, ENQUIRY_STATUSES } from "./enquiry-import";

type Tx = Prisma.TransactionClient | PrismaClient;

/** Creates an enquiry entered by staff (manual form or bulk upload). */
export async function createStaffEnquiry(tx: Tx, r: EnquiryRecord) {
  const enquiryNumber = await generateDocumentNumber("ENQ", tx as never);
  const source = r.source && ENQUIRY_SOURCES.includes(r.source) ? r.source : "OTHER";
  const status = r.status && ENQUIRY_STATUSES.includes(r.status) ? r.status : "NEW";
  return tx.enquiry.create({
    data: {
      enquiryNumber,
      contactName: r.contactName.trim(),
      companyName: r.companyName?.trim() || null,
      email: (r.email || "").trim().toLowerCase(),
      phone: (r.phone || "").trim(),
      productOfInterest: r.productOfInterest?.trim() || null,
      category: r.category?.trim() || null,
      requestedQuantity: r.requestedQuantity ?? null,
      unit: r.unit?.trim() || "KG",
      message: r.message?.trim() || "(entered by staff)",
      status,
      source,
      assignedToName: r.assignedToName?.trim() || null,
      ...(r.date ? { createdAt: r.date } : {}),
    },
  });
}
