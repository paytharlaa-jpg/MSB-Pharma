import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { parseEnquiryWorkbook } from "@/lib/enquiry-import";
import { createStaffEnquiry } from "@/lib/enquiry-create";
import { notifyBulkAssigned, findEmployeeByName } from "@/lib/lead-notify";

/** POST multipart: file=<xlsx|csv>, preview=1 (optional) */
export async function POST(request: Request) {
  const user = await requireModule(request, "enquiries", { write: true });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose an Excel or CSV file" }, { status: 400 });
    if (file.size > 10 * 1024 * 1024) return NextResponse.json({ error: "File is larger than 10 MB" }, { status: 400 });
    const { records, errors } = parseEnquiryWorkbook(Buffer.from(await file.arrayBuffer()));
    if (form.get("preview") === "1" || records.length === 0) {
      return NextResponse.json({ success: true, preview: true, total: records.length, errors, sample: records.slice(0, 8) });
    }
    const assigned = new Map<string, string[]>(); // employee name -> enquiry numbers
    // sequential so enquiry numbers stay in order
    const created = await prisma.$transaction(
      async (tx) => {
        let n = 0;
        for (const r of records) {
          const e = await createStaffEnquiry(tx, r);
          if (e.assignedToName) assigned.set(e.assignedToName, [...(assigned.get(e.assignedToName) || []), e.enquiryNumber]);
          n++;
        }
        return n;
      },
      { timeout: 120000 }
    );
    // Link the leads to the employees' accounts and send each one a single summary notification
    for (const [name, numbers] of assigned) {
      const emp = await findEmployeeByName(name);
      if (emp) await prisma.enquiry.updateMany({ where: { enquiryNumber: { in: numbers } }, data: { assignedToUserId: emp.id } });
    }
    await notifyBulkAssigned(assigned, user);
    await createAuditLog({ entityType: "ENQUIRY", entityId: "bulk-import", action: "BULK_IMPORT", performedByUserId: user.id, userEmail: user.email, details: { file: file.name, created } });
    return NextResponse.json({ success: true, added: created, errors });
  } catch (error) {
    console.error("Enquiry import error:", error);
    return NextResponse.json({ error: "Could not read that file. Use the enquiry template." }, { status: 400 });
  }
}
