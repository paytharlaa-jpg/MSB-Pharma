/** Employee profile fields (Super Admin only). */
export const EMPLOYEE_PROFILE_FIELDS = [
  "phone",
  "alternatePhone",
  "address",
  "aadhaarNumber",
  "panNumber",
  "bankName",
  "bankAccountNo",
  "bankBranch",
  "bankIfsc",
] as const;

export const EMPLOYEE_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  designation: true,
  allowedModules: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  phone: true,
  alternatePhone: true,
  address: true,
  aadhaarNumber: true,
  panNumber: true,
  bankName: true,
  bankAccountNo: true,
  bankBranch: true,
  bankIfsc: true,
  joiningDate: true,
  lastWorkingDate: true,
  formerEmail: true,
} as const;

const date = (v: unknown) => {
  if (typeof v !== "string" || !v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
};

/**
 * Picks the profile fields from a request body. With `partial`, only keys present in the body are
 * returned (for updates). Aadhaar keeps digits only; PAN / IFSC are upper-cased.
 */
export function pickEmployeeProfile(body: Record<string, unknown>, partial = false) {
  const out: Record<string, string | Date | null> = {};
  for (const k of EMPLOYEE_PROFILE_FIELDS) {
    if (partial && !(k in body)) continue;
    let v = typeof body[k] === "string" ? (body[k] as string).trim() : "";
    if (k === "aadhaarNumber") v = v.replace(/\D/g, "").slice(0, 12);
    if (k === "panNumber" || k === "bankIfsc") v = v.toUpperCase();
    out[k] = v || null;
  }
  for (const k of ["joiningDate", "lastWorkingDate"] as const) {
    if (partial && !(k in body)) continue;
    out[k] = date(body[k]);
  }
  return out;
}

export function validateEmployeeProfile(p: Record<string, unknown>): string | null {
  const aadhaar = p.aadhaarNumber as string | null | undefined;
  if (aadhaar && aadhaar.length !== 12) return "Aadhaar number must have 12 digits";
  const pan = p.panNumber as string | null | undefined;
  if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) return "PAN must look like ABCDE1234F";
  const ifsc = p.bankIfsc as string | null | undefined;
  if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return "IFSC must look like HDFC0001234";
  return null;
}

/** Email given to a leaver's record so their original login email can pass to a successor. */
export function archivedEmail(email: string, lastWorkingDate: Date, id: string) {
  const d = lastWorkingDate.toISOString().slice(0, 10).replace(/-/g, "");
  return `left-${d}-${id.slice(-6)}.${email}`;
}
