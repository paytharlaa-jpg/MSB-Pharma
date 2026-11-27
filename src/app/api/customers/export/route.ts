import { partyExport } from "@/lib/party-routes";

export async function GET(request: Request) {
  return partyExport(request, "customer");
}
