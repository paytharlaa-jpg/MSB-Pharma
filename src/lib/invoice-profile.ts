/**
 * Company Profile: everything printed on MSB PHARMACHEM documents (tax invoice, proforma,
 * quotation, purchase order, export invoice, packing list, sales return, GRN).
 * Stored as JSON in SiteSettings.invoiceProfile and edited by the Super Admin
 * (Settings > Company Profile, or Invoices > Invoice Settings). Defaults are the details on the
 * public website; blank registration numbers print as "______" lines.
 */
export interface InvoiceProfile {
  companyName: string;
  address: string;
  phone: string;
  email: string; // general email
  salesEmail: string; // quotations / proforma
  purchaseEmail: string; // purchase orders
  website: string;
  gstin: string;
  pan: string;
  iec: string;
  drugLicence: string;
  bankAccountName: string;
  bankName: string;
  bankAccountNo: string;
  bankIfsc: string;
  bankAccountType: string;
  bankSwift: string;
  bankAdCode: string;
  lutArn: string;
  defaultTerms: string; // tax invoice
  quotationTerms: string;
  proformaTerms: string;
  poTerms: string;
  exportDeclaration: string;
  exportClaims: string;
  packingDeclaration: string;
  salesReturnDeclaration: string;
}
export type CompanyProfile = InvoiceProfile;

export const DEFAULT_INVOICE_TERMS = [
  "Declaration: We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.",
  "1. Goods once sold will not be taken back or exchanged except for quality non-conformity reported in writing within 7 days of receipt.",
  "2. Interest @ 18% p.a. will be charged on payments delayed beyond the due date.",
  "3. Certificate of Analysis (CoA) and MSDS are supplied with each batch, where applicable.",
  "4. Subject to Hyderabad, Telangana jurisdiction only. E. & O.E.",
].join("\n");

export const DEFAULT_PROFORMA_TERMS = [
  "1. This is a Proforma Invoice and not a tax invoice. The Tax Invoice will be issued at the time of dispatch.",
  "2. Prices are valid for the period stated above; GST as applicable at the time of supply.",
  "3. Goods will be dispatched after receipt of payment / order confirmation, as agreed.",
  "4. Goods once sold will not be taken back.",
  "5. Subject to Hyderabad Jurisdiction.",
  "6. Other miscellaneous charges will be borne by the Party.",
  "7. Material to be tested and any quality problems informed within 7 days of receipt.",
].join("\n");

export const DEFAULT_QUOTATION_TERMS = [
  "1. Prices are valid for the period stated above; GST as applicable at the time of supply.",
  "2. Delivery subject to stock availability and prior sale; lead time as stated above.",
  "3. Goods are supplied with batch-wise COA and MSDS. Other documents on request.",
  "4. Payment and delivery terms as stated above. A Proforma Invoice will be issued on order confirmation.",
  "5. Subject to Hyderabad Jurisdiction.",
].join("\n");

export const DEFAULT_PO_TERMS = [
  "1. Goods must conform to the agreed specification / pharmacopoeia and be supplied with batch-wise COA, batch no., Mfg. & Exp. dates; MSDS / TDS and GMP / licence copies on request. Minimum remaining shelf life at delivery: 80%.",
  "2. Packing must be sealed and tamper-evident, labelled with product name, batch no., Mfg./Exp. date, net weight and storage condition. Loss or damage in transit is at Supplier's risk.",
  "3. GST: Supplier shall issue a GST tax invoice quoting this PO No., Buyer's GSTIN and the HSN code, with e-invoice (IRN / QR) and e-way bill as applicable, and dispatch documents (LR / AWB, COA) with each consignment.",
  "4. Input tax credit will be availed on invoices reflected in Buyer's GSTR-2B; Supplier must file GSTR-1 on time and remit the tax charged. Credit / debit notes for any rate or value difference must be raised as per GST law.",
  "5. Goods are subject to inspection and QC approval on receipt; non-conforming goods may be rejected and returned at Supplier's cost within 7 days of receipt.",
  "6. Prices, taxes and delivery period are as stated above; any change needs prior written approval. This PO is firm only on Supplier's written acceptance; delay may lead to cancellation or reduction of the order.",
  "7. Payment as per terms above, after receipt of GRN-matched invoice and QC approval. Disputes are subject to Hyderabad jurisdiction.",
].join("\n");

export const DEFAULT_EXPORT_DECLARATION = [
  "1. We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.",
  "2. Goods are of Indian origin. Supply is meant for export under Letter of Undertaking (LUT) without payment of Integrated Tax.",
  "3. Payment to be made in the invoice currency only, to the bank account stated above.",
].join("\n");

export const DEFAULT_EXPORT_CLAIMS = [
  "15 calendar days: Good commercial inspection and complaint period.",
  "Written complaints only: Essential, with evidence (COA, batch number, photographs and laboratory reports, as applicable).",
  "Payment protection: LC at sight payment obligations remain independent of ordinary quality complaints, subject to LC terms and applicable law.",
].join("\n");

export const DEFAULT_PACKING_DECLARATION = [
  "1. We declare that the particulars given in this packing list are true and correct and the goods are packed and marked as stated above.",
  "2. This packing list is issued against the Export Invoice referred to above. Goods are of Indian origin.",
].join("\n");

export const DEFAULT_SALES_RETURN_DECLARATION =
  "Goods received back are as stated above. Credit Note, where issued, is raised against the original tax invoice referred above in accordance with Section 34 of the CGST Act, 2017, after inspection and approval, as per the terms of the original sale.";

export const EMPTY_PROFILE: InvoiceProfile = {
  companyName: "MSB PHARMACHEM",
  address: "Plot No. 128, Kamala Prasanna Nagar, Allwyn Colony, Kukatpally, Hyderabad - 500072, Telangana, India",
  phone: "+91 8008335333",
  email: "mohank9@gmail.com",
  salesEmail: "sales@msbpharmachem.com",
  purchaseEmail: "purchases@msbpharmachem.com",
  website: "",
  gstin: "",
  pan: "",
  iec: "",
  drugLicence: "",
  bankAccountName: "MSB PHARMACHEM",
  bankName: "",
  bankAccountNo: "",
  bankIfsc: "",
  bankAccountType: "Current",
  bankSwift: "",
  bankAdCode: "",
  lutArn: "",
  defaultTerms: DEFAULT_INVOICE_TERMS,
  quotationTerms: DEFAULT_QUOTATION_TERMS,
  proformaTerms: DEFAULT_PROFORMA_TERMS,
  poTerms: DEFAULT_PO_TERMS,
  exportDeclaration: DEFAULT_EXPORT_DECLARATION,
  exportClaims: DEFAULT_EXPORT_CLAIMS,
  packingDeclaration: DEFAULT_PACKING_DECLARATION,
  salesReturnDeclaration: DEFAULT_SALES_RETURN_DECLARATION,
};

const LONG_FIELDS = new Set<keyof InvoiceProfile>([
  "defaultTerms",
  "quotationTerms",
  "proformaTerms",
  "poTerms",
  "exportDeclaration",
  "exportClaims",
  "packingDeclaration",
  "salesReturnDeclaration",
  "address",
]);

/** Parses stored JSON over the defaults; unknown keys are ignored, empty long texts fall back. */
export function parseInvoiceProfile(json: string | null | undefined, base: InvoiceProfile = EMPTY_PROFILE): InvoiceProfile {
  let raw: Partial<InvoiceProfile> = {};
  try {
    raw = json ? (JSON.parse(json) as Partial<InvoiceProfile>) : {};
  } catch {
    raw = {};
  }
  const out = { ...base };
  for (const k of Object.keys(EMPTY_PROFILE) as (keyof InvoiceProfile)[]) {
    const v = raw[k];
    if (typeof v === "string") out[k] = v.slice(0, LONG_FIELDS.has(k) ? 4000 : 200);
  }
  for (const k of LONG_FIELDS) if (k !== "address" && !out[k].trim()) out[k] = EMPTY_PROFILE[k];
  if (!out.companyName.trim()) out.companyName = EMPTY_PROFILE.companyName;
  return out;
}

export const PROFILE_FIELD_LABELS: { key: keyof InvoiceProfile; label: string; group: string; long?: boolean; upper?: boolean; max?: number }[] = [
  { key: "companyName", label: "Company Name", group: "Company" },
  { key: "address", label: "Address", group: "Company", long: true },
  { key: "phone", label: "Mobile / Phone", group: "Company" },
  { key: "email", label: "General Email", group: "Company" },
  { key: "salesEmail", label: "Sales Email (Quotations / Proforma)", group: "Company" },
  { key: "purchaseEmail", label: "Purchase Email (Purchase Orders)", group: "Company" },
  { key: "website", label: "Website", group: "Company" },
  { key: "gstin", label: "GSTIN", group: "Registrations", upper: true, max: 15 },
  { key: "pan", label: "PAN", group: "Registrations", upper: true, max: 10 },
  { key: "iec", label: "IEC", group: "Registrations", upper: true, max: 10 },
  { key: "drugLicence", label: "Drug / Trade Licence No.", group: "Registrations" },
  { key: "lutArn", label: "LUT ARN & Date (exports)", group: "Registrations" },
  { key: "bankAccountName", label: "Account Name / Beneficiary", group: "Bank" },
  { key: "bankName", label: "Bank & Branch", group: "Bank" },
  { key: "bankAccountNo", label: "Account No.", group: "Bank" },
  { key: "bankIfsc", label: "IFSC", group: "Bank", upper: true, max: 11 },
  { key: "bankAccountType", label: "A/c Type", group: "Bank" },
  { key: "bankSwift", label: "SWIFT Code (exports)", group: "Bank", upper: true },
  { key: "bankAdCode", label: "AD Code (exports)", group: "Bank" },
  { key: "defaultTerms", label: "Tax Invoice Terms", group: "Terms", long: true },
  { key: "quotationTerms", label: "Quotation Terms", group: "Terms", long: true },
  { key: "proformaTerms", label: "Proforma Invoice Terms", group: "Terms", long: true },
  { key: "poTerms", label: "Purchase Order Terms", group: "Terms", long: true },
  { key: "exportDeclaration", label: "Export Invoice Declaration", group: "Terms", long: true },
  { key: "exportClaims", label: "Export Claims & Complaints", group: "Terms", long: true },
  { key: "packingDeclaration", label: "Packing List Declaration", group: "Terms", long: true },
  { key: "salesReturnDeclaration", label: "Sales Return Declaration", group: "Terms", long: true },
];
