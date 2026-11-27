import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser, hashPassword } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { archivedEmail, pickEmployeeProfile, validateEmployeeProfile, EMPLOYEE_SELECT } from "@/lib/employee-profile";

/**
 * POST /api/admin/users/:id/handover
 * Body: { lastWorkingDate, successor?: { name, password, joiningDate, designation?, role?, ...profile } }
 *
 * Marks the employee as left (inactive, last working date) and keeps all their history.
 * With a successor, the leaver's login email is handed to the new employee: the leaver's record
 * keeps the old address in `formerEmail`, and the successor logs in with that same email.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getSessionUser(request);
  if (!admin || admin.role !== "SUPER_ADMIN") return NextResponse.json({ error: "Admin privileges required" }, { status: 403 });

  try {
    const { id } = await params;
    const body = await request.json();
    const lwd = body.lastWorkingDate ? new Date(body.lastWorkingDate) : null;
    if (!lwd || isNaN(lwd.getTime())) return NextResponse.json({ error: "Last working date is required" }, { status: 400 });
    if (id === admin.id) return NextResponse.json({ error: "You cannot hand over your own account" }, { status: 400 });

    const leaver = await prisma.user.findUnique({ where: { id } });
    if (!leaver) return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    if (leaver.formerEmail) return NextResponse.json({ error: "This employee has already left" }, { status: 400 });

    const s = body.successor as Record<string, unknown> | undefined;
    let successorData: Parameters<typeof prisma.user.create>[0]["data"] | null = null;
    if (s) {
      const name = typeof s.name === "string" ? s.name.trim() : "";
      const password = typeof s.password === "string" ? s.password : "";
      if (!name) return NextResponse.json({ error: "New employee name is required" }, { status: 400 });
      if (password.length < 8) return NextResponse.json({ error: "Temporary password must be at least 8 characters" }, { status: 400 });
      const profile = pickEmployeeProfile(s);
      const err = validateEmployeeProfile(profile);
      if (err) return NextResponse.json({ error: err }, { status: 400 });
      if (!profile.joiningDate) return NextResponse.json({ error: "Joining date of the new employee is required" }, { status: 400 });
      successorData = {
        name,
        email: leaver.email,
        passwordHash: await hashPassword(password),
        role: typeof s.role === "string" && s.role ? s.role : leaver.role,
        designation: typeof s.designation === "string" && s.designation.trim() ? s.designation.trim() : leaver.designation,
        allowedModules: leaver.allowedModules,
        isActive: true,
        ...profile,
      };
    }

    const result = await prisma.$transaction(async (tx) => {
      const left = await tx.user.update({
        where: { id },
        data: {
          isActive: false,
          lastWorkingDate: lwd,
          ...(successorData ? { formerEmail: leaver.email, email: archivedEmail(leaver.email, lwd, leaver.id) } : {}),
        },
        select: EMPLOYEE_SELECT,
      });
      // sign the leaver out everywhere: drop any pending reset tokens
      await tx.passwordResetToken.deleteMany({ where: { userId: id } });
      const successor = successorData ? await tx.user.create({ data: successorData, select: EMPLOYEE_SELECT }) : null;
      return { left, successor };
    });

    await createAuditLog({
      entityType: "USER",
      entityId: id,
      action: "HANDOVER",
      performedByUserId: admin.id,
      userEmail: admin.email,
      details: {
        leaver: leaver.name,
        email: leaver.email,
        lastWorkingDate: lwd.toISOString().slice(0, 10),
        successor: result.successor?.name ?? null,
      },
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Handover error:", error);
    return NextResponse.json({ error: "Failed to complete the handover" }, { status: 500 });
  }
}
