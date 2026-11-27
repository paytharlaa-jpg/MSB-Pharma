import { partyTemplate } from "@/lib/party-routes";

export async function GET(request: Request) {
  return partyTemplate(request, "customer");
}
