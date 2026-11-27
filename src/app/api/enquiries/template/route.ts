import { NextResponse } from "next/server";
import { requireModule } from "@/lib/auth";
import { buildEnquiryTemplate } from "@/lib/enquiry-import";

export async function GET(request: Request) {
  const user = await requireModule(request, "enquiries");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return new NextResponse(new Uint8Array(buildEnquiryTemplate()), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="MSB_Enquiry_Upload_Template.xlsx"',
    },
  });
}
