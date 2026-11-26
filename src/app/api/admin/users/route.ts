import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser, hashPassword } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Only Admin can view staff list
    if (user.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Access denied. Admin privileges required." }, { status: 403 });
    }

    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        designation: true,
        allowedModules: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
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
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, users });
  } catch (error: unknown) {
    console.error("Users GET error:", error);
    return NextResponse.json({ error: "Failed to fetch users" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const sessionUser = await getSessionUser(request);
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (sessionUser.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Access denied. Admin privileges required." }, { status: 403 });
    }

    const body = await request.json();
    const { name, email, password, role, designation, allowedModules } = body;

    if (!name || !email || !password) {
      return NextResponse.json(
        { error: "Name, email, and temporary password are required" },
        { status: 400 }
      );
    }

    const emailNormalized = email.toLowerCase().trim();

    const existing = await prisma.user.findUnique({
      where: { email: emailNormalized },
    });

    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);

    const allowedModulesStr =
      allowedModules && Array.isArray(allowedModules)
        ? JSON.stringify(allowedModules)
        : typeof allowedModules === "string"
        ? allowedModules
        : null;

    const newUser = await prisma.user.create({
      data: {
        name: name.trim(),
        email: emailNormalized,
        passwordHash,
        role: role || "SALES",
        designation: designation?.trim() || null,
        allowedModules: allowedModulesStr,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        designation: true,
        allowedModules: true,
        isActive: true,
        createdAt: true,
      },
    });

    await createAuditLog({
      entityType: "USER",
      entityId: newUser.id,
      action: "CREATE",
      performedByUserId: sessionUser.id,
      userEmail: sessionUser.email,
      details: {
        createdUserEmail: newUser.email,
        role: newUser.role,
        designation: newUser.designation,
      },
    });

    return NextResponse.json({ success: true, user: newUser });
  } catch (error: unknown) {
    console.error("Users POST error:", error);
    return NextResponse.json({ error: "Failed to create user account" }, { status: 500 });
  }
}
