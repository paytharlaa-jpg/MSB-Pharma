import { partyImport } from "@/lib/party-routes";

export async function POST(request: Request) {
  return partyImport(request, "customer");
}
