import { NextResponse } from "next/server";
import { requireModule } from "@/lib/auth";
import { buildProductTemplate } from "@/lib/product-import";

export async function GET(request: Request) {
  const user = await requireModule(request, "products");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return new NextResponse(new Uint8Array(buildProductTemplate()), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="MSB_Product_Upload_Template.xlsx"',
    },
  });
}
