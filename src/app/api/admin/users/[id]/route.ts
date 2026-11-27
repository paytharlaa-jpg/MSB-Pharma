import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { EMPLOYEE_SELECT, pickEmployeeProfile, validateEmployeeProfile } from "@/lib/employee-profile";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUser(request);
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (sessionUser.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Access denied. Admin privileges required." }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();
    const { name, email, role, designation, allowedModules, isActive } = body;

    const profile = pickEmployeeProfile(body, true);
    const profileError = validateEmployeeProfile(profile);
    if (profileError) return NextResponse.json({ error: profileError }, { status: 400 });

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "User account not found" }, { status: 404 });
    }

    // Check email uniqueness if modified
    if (email && email.toLowerCase().trim() !== existing.email) {
      const emailConflict = await prisma.user.findUnique({
        where: { email: email.toLowerCase().trim() },
      });
      if (emailConflict) {
        return NextResponse.json({ error: "Another account already uses this email" }, { status: 400 });
      }
    }

    const allowedModulesStr =
      allowedModules !== undefined
        ? Array.isArray(allowedModules)
          ? JSON.stringify(allowedModules)
          : allowedModules
        : existing.allowedModules;

    const updated = await prisma.user.update({
      where: { id },
      data: {
        name: name !== undefined ? name.trim() : existing.name,
        email: email !== undefined ? email.toLowerCase().trim() : existing.email,
        role: role !== undefined ? role : existing.role,
        designation: designation !== undefined ? (designation?.trim() || null) : existing.designation,
        allowedModules: allowedModulesStr,
        isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
        ...profile,
      },
      select: EMPLOYEE_SELECT,
    });

    await createAuditLog({
      entityType: "USER",
      entityId: id,
      action: "UPDATE",
      performedByUserId: sessionUser.id,
      userEmail: sessionUser.email,
      details: {
        targetUserEmail: updated.email,
        role: updated.role,
        designation: updated.designation,
        isActive: updated.isActive,
      },
    });

    return NextResponse.json({ success: true, user: updated });
  } catch (error: unknown) {
    console.error("User PUT error:", error);
    return NextResponse.json({ error: "Failed to update user account" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUser(request);
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (sessionUser.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Access denied. Admin privileges required." }, { status: 403 });
    }

    const { id } = await params;

    if (id === sessionUser.id) {
      return NextResponse.json({ error: "You cannot delete your own account" }, { status: 400 });
    }

    const existing = await prisma.user.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            quotations: true,
            invoices: true,
            deliveryChallans: true,
            purchaseOrders: true,
            goodsReceiptNotes: true,
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "User account not found" }, { status: 404 });
    }

    const hasRecords =
      existing._count.quotations > 0 ||
      existing._count.invoices > 0 ||
      existing._count.deliveryChallans > 0 ||
      existing._count.purchaseOrders > 0 ||
      existing._count.goodsReceiptNotes > 0;

    if (hasRecords) {
      // Soft deactivate
      const deactivated = await prisma.user.update({
        where: { id },
        data: { isActive: false },
        select: { id: true, name: true, email: true, isActive: true },
      });

      await createAuditLog({
        entityType: "USER",
        entityId: id,
        action: "STATUS_CHANGE",
        performedByUserId: sessionUser.id,
        userEmail: sessionUser.email,
        details: { action: "DEACTIVATED", reason: "Has linked audit/business records" },
      });

      return NextResponse.json({
        success: true,
        message: "User account has linked business records; account has been safely deactivated.",
        user: deactivated,
      });
    }

    await prisma.user.delete({ where: { id } });

    await createAuditLog({
      entityType: "USER",
      entityId: id,
      action: "DELETE",
      performedByUserId: sessionUser.id,
      userEmail: sessionUser.email,
      details: { deletedUserEmail: existing.email },
    });

    return NextResponse.json({ success: true, message: "User account deleted successfully" });
  } catch (error: unknown) {
    console.error("User DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete user account" }, { status: 500 });
  }
}
