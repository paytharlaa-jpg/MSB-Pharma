import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const challan = await prisma.deliveryChallan.findUnique({
      where: { id },
      include: {
        customer: true,
        invoice: true,
        createdBy: { select: { id: true, name: true, email: true } },
        items: {
          orderBy: { id: "asc" },
          include: {
            product: { select: { id: true, name: true, sku: true, unitOfMeasurement: true, grade: true } },
            batch: true,
          },
        },
      },
    });

    if (!challan) {
      return NextResponse.json({ error: "Delivery Challan not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, challan });
  } catch (error: unknown) {
    console.error("Challan GET by ID error:", error);
    return NextResponse.json({ error: "Failed to fetch delivery challan" }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const {
      status,
      customerId,
      invoiceId,
      deliveryDate,
      deliveryAddress,
      dispatchDetails,
      vehicleNumber,
      driverName,
      driverPhone,
      transporterName,
      lrNumber,
      notes,
      items,
    } = body;

    const existing = await prisma.deliveryChallan.findUnique({
      where: { id },
      include: { items: { orderBy: { id: "asc" } } },
    });

    if (!existing) {
      return NextResponse.json({ error: "Delivery Challan not found" }, { status: 404 });
    }

    // Status quick update
    if (status && Object.keys(body).length === 1) {
      const updated = await prisma.deliveryChallan.update({
        where: { id },
        data: { status },
      });

      await createAuditLog({
        entityType: "CHALLAN",
        entityId: id,
        action: "STATUS_CHANGE",
        performedByUserId: user.id,
        userEmail: user.email,
        details: { oldStatus: existing.status, newStatus: status, challanNumber: existing.challanNumber },
      });

      return NextResponse.json({ success: true, challan: updated });
    }

    // Full Delivery Challan editing including Driver Details
    if (items && Array.isArray(items) && items.length > 0) {
      await prisma.deliveryChallanItem.deleteMany({ where: { deliveryChallanId: id } });

      const newItems = items.map((item: any) => ({
        deliveryChallanId: id,
        productId: item.productId || null,
        description: typeof item.description === "string" ? item.description.trim() : "",
        batchId: item.batchId || null,
        quantity: Number(item.quantity) || 1,
        unit: item.unit || "KG",
      }));

      await prisma.deliveryChallanItem.createMany({ data: newItems });
    }

    const updated = await prisma.deliveryChallan.update({
      where: { id },
      data: {
        customerId: customerId || existing.customerId,
        invoiceId: invoiceId !== undefined ? invoiceId || null : existing.invoiceId,
        deliveryDate: deliveryDate ? new Date(deliveryDate) : existing.deliveryDate,
        deliveryAddress: deliveryAddress !== undefined ? deliveryAddress : existing.deliveryAddress,
        dispatchDetails: dispatchDetails !== undefined ? dispatchDetails : existing.dispatchDetails,
        vehicleNumber: vehicleNumber !== undefined ? vehicleNumber : existing.vehicleNumber,
        driverName: driverName !== undefined ? driverName : existing.driverName,
        driverPhone: driverPhone !== undefined ? driverPhone : existing.driverPhone,
        transporterName: transporterName !== undefined ? transporterName : existing.transporterName,
        lrNumber: lrNumber !== undefined ? lrNumber : existing.lrNumber,
        notes: notes !== undefined ? notes : existing.notes,
        status: status || existing.status,
      },
      include: {
        customer: true,
        items: { orderBy: { id: "asc" }, include: { product: true, batch: true } },
      },
    });

    await createAuditLog({
      entityType: "CHALLAN",
      entityId: id,
      action: "UPDATE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: {
        challanNumber: updated.challanNumber,
        driverName: updated.driverName,
        vehicleNumber: updated.vehicleNumber,
      },
    });

    return NextResponse.json({ success: true, challan: updated });
  } catch (error: unknown) {
    console.error("Challan PUT error:", error);
    return NextResponse.json({ error: "Failed to update delivery challan" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const existing = await prisma.deliveryChallan.findUnique({ where: { id } });

    if (!existing) {
      return NextResponse.json({ error: "Delivery Challan not found" }, { status: 404 });
    }

    await prisma.deliveryChallan.delete({ where: { id } });

    await createAuditLog({
      entityType: "CHALLAN",
      entityId: id,
      action: "DELETE",
      performedByUserId: user.id,
      userEmail: user.email,
      details: { challanNumber: existing.challanNumber },
    });

    return NextResponse.json({ success: true, message: "Delivery Challan deleted successfully" });
  } catch (error: unknown) {
    console.error("Challan DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete delivery challan" }, { status: 500 });
  }
}
