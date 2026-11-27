import { NextResponse } from "next/server";
import { getSessionUser, requireAdmin } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { loadCompanyProfile, saveInvoiceProfile } from "@/lib/invoice-profile-server";

/** Company Profile used on every document. Any signed-in user may read it; only the Super Admin may change it. */
export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ success: true, profile: await loadCompanyProfile() });
}

export async function PUT(request: Request) {
  const user = await requireAdmin(request);
  if (!user) return NextResponse.json({ error: "Only the Super Admin can change company details" }, { status: 403 });
  try {
    const profile = await saveInvoiceProfile(await request.json());
    await createAuditLog({
      entityType: "SETTINGS",
      entityId: "company-profile",
      action: "UPDATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { phone: profile.phone, email: profile.email, gstin: profile.gstin },
    });
    return NextResponse.json({ success: true, profile });
  } catch (error) {
    console.error("Company profile error:", error);
    return NextResponse.json({ error: "Failed to save company details" }, { status: 500 });
  }
}
