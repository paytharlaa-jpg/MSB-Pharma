import { prisma } from "./db";
import { parseInvoiceProfile, InvoiceProfile } from "./invoice-profile";

export async function loadInvoiceProfile(): Promise<InvoiceProfile> {
  const row = await prisma.siteSettings.findUnique({ where: { id: "default" }, select: { invoiceProfile: true } });
  return parseInvoiceProfile(row?.invoiceProfile);
}
export const loadCompanyProfile = loadInvoiceProfile;

/** Merges the given fields into the stored profile (fields not sent are kept). */
export async function saveInvoiceProfile(input: unknown): Promise<InvoiceProfile> {
  const current = await loadInvoiceProfile();
  const profile = parseInvoiceProfile(JSON.stringify(input ?? {}), current);
  const json = JSON.stringify(profile);
  await prisma.siteSettings.upsert({
    where: { id: "default" },
    update: {
      invoiceProfile: json,
      // keep the legacy columns in step for any older screen that still reads them
      companyName: profile.companyName,
      phone: profile.phone,
      email: profile.email,
      address: profile.address,
      gstNumber: profile.gstin,
      panNumber: profile.pan,
      invoiceTerms: profile.defaultTerms,
      quotationTerms: profile.quotationTerms,
    },
    create: { id: "default", invoiceProfile: json },
  });
  return profile;
}
