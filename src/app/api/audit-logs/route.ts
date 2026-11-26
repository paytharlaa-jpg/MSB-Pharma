import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Access denied. Admin privileges required." }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const entityType = searchParams.get("entityType");
    const action = searchParams.get("action");
    const limit = Math.min(Number(searchParams.get("limit")) || 100, 250);

    const where: any = {};
    if (entityType && entityType !== "ALL") {
      where.entityType = entityType;
    }
    if (action && action !== "ALL") {
      where.action = action;
    }

    const auditLogs = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      include: {
        performedBy: {
          select: { id: true, name: true, email: true, role: true, designation: true },
        },
      },
    });

    return NextResponse.json({ success: true, auditLogs });
  } catch (error: unknown) {
    console.error("Audit Logs GET error:", error);
    return NextResponse.json({ error: "Failed to fetch audit logs" }, { status: 500 });
  }
}
