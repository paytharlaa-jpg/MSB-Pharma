import { prisma } from "./db";

/** Current employee with this display name (as picked in the "Assigned to" list). */
export async function findEmployeeByName(name: string | null | undefined) {
  const n = (name || "").trim();
  if (!n) return null;
  return prisma.user.findFirst({ where: { name: n, isActive: true, lastWorkingDate: null }, select: { id: true, name: true } });
}

/**
 * Bell notification to the employee a lead was assigned to (not when people assign to themselves).
 * Also links the lead to that employee's account. Never throws: a failed notification must not
 * block saving the lead.
 */
export async function notifyLeadAssigned(
  enquiry: { id: string; enquiryNumber: string; contactName: string; companyName: string | null; productOfInterest: string | null },
  assignedToName: string | null | undefined,
  byUser: { id: string; name?: string | null } | null
) {
  try {
    const emp = await findEmployeeByName(assignedToName);
    if (!emp) return;
    await prisma.enquiry.update({ where: { id: enquiry.id }, data: { assignedToUserId: emp.id } });
    if (byUser && byUser.id === emp.id) return;
    await prisma.notification.create({
      data: {
        userId: emp.id,
        type: "ENQUIRY",
        title: `Lead assigned to you: ${enquiry.enquiryNumber}`,
        message: `${enquiry.contactName}${enquiry.companyName ? ` (${enquiry.companyName})` : ""}${enquiry.productOfInterest ? ` – ${enquiry.productOfInterest}` : ""}${byUser?.name ? `. Assigned by ${byUser.name}.` : "."}`,
        link: `/dashboard/enquiries?search=${encodeURIComponent(enquiry.enquiryNumber)}`,
        entityId: enquiry.id,
      },
    });
  } catch (err) {
    console.error("Lead assignment notification failed:", err);
  }
}

/** One summary notification per employee after a bulk upload. */
export async function notifyBulkAssigned(byName: Map<string, string[]>, byUser: { id: string; name?: string | null }) {
  for (const [name, numbers] of byName) {
    try {
      const emp = await findEmployeeByName(name);
      if (!emp || emp.id === byUser.id || !numbers.length) continue;
      await prisma.notification.create({
        data: {
          userId: emp.id,
          type: "ENQUIRY",
          title: `${numbers.length} lead${numbers.length > 1 ? "s" : ""} assigned to you`,
          message: `${numbers.slice(0, 5).join(", ")}${numbers.length > 5 ? ` and ${numbers.length - 5} more` : ""}${byUser.name ? `. Assigned by ${byUser.name} (bulk upload).` : "."}`,
          link: "/dashboard/enquiries",
        },
      });
    } catch (err) {
      console.error("Bulk lead notification failed:", err);
    }
  }
}
