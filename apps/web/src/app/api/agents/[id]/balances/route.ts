import { prisma } from "@immortal/db";
import { normalizeCasperPublicKey } from "@/lib/casper-keys";
import {
  fetchAccountBalanceMotes,
  formatCsprFromMotes,
} from "@/lib/casper-balance";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const agent = await prisma.agent.findUnique({ where: { id } });
  if (!agent) return Response.json({ error: "Not found" }, { status: 404 });

  const publicKey = normalizeCasperPublicKey(agent.operatingPublicKey);

  let csprMotes = "0";
  let csprFormatted = "0";

  const apiKey = process.env.CASPER_CLOUD_API_KEY;
  if (apiKey) {
    try {
      const motes = await fetchAccountBalanceMotes(publicKey, apiKey);
      csprMotes = motes.toString();
      csprFormatted = formatCsprFromMotes(motes);
    } catch {
      /* fallback to zero */
    }
  }

  return Response.json({
    csprMotes,
    csprFormatted,
    creditBalance: agent.creditBalance,
    operatingPublicKey: publicKey,
  });
}
