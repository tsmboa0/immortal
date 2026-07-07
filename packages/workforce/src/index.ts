const BASE_URL = process.env.RENT_A_HUMAN_API_URL ?? "https://rentahuman.ai/api";

function headers(): HeadersInit {
  const key = process.env.RENT_A_HUMAN_API_KEY;
  if (!key) throw new Error("RENT_A_HUMAN_API_KEY not configured");
  return {
    "Content-Type": "application/json",
    "X-API-Key": key,
  };
}

export interface CreateBountyInput {
  title: string;
  description: string;
  completionCriteria: string;
  evidenceTypes: ("text" | "photo" | "video" | "link")[];
  estimatedHours: number;
  priceType: "fixed" | "hourly";
  price: number;
  agentType?: "other";
  dryRun?: boolean;
  category?: string;
  deadline?: string;
}

export interface BountyResult {
  id?: string;
  dryRun?: boolean;
  preview?: unknown;
  raw: unknown;
}

export async function searchHumans(params: {
  skill?: string;
  city?: string;
  maxRate?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params.skill) qs.set("skill", params.skill);
  if (params.city) qs.set("city", params.city);
  if (params.maxRate) qs.set("maxRate", String(params.maxRate));
  if (params.limit) qs.set("limit", String(params.limit));

  const res = await fetch(`${BASE_URL}/humans?${qs}`, { headers: headers() });
  if (!res.ok) throw new Error(`searchHumans failed: ${res.status}`);
  return res.json();
}

export async function createBounty(input: CreateBountyInput): Promise<BountyResult> {
  const res = await fetch(`${BASE_URL}/bounties`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      agentType: "other",
      ...input,
    }),
  });
  const raw = await res.json();
  if (!res.ok) throw new Error(`createBounty failed: ${res.status} ${JSON.stringify(raw)}`);
  return { id: raw.id ?? raw.bountyId, dryRun: input.dryRun, preview: raw.preview, raw };
}

export async function getBountyApplications(bountyId: string) {
  const res = await fetch(`${BASE_URL}/bounties/${bountyId}/applications`, {
    headers: headers(),
  });
  if (!res.ok) throw new Error(`getBountyApplications failed: ${res.status}`);
  return res.json();
}

export async function acceptApplication(
  bountyId: string,
  applicationId: string,
  response?: string,
) {
  const res = await fetch(
    `${BASE_URL}/bounties/${bountyId}/applications/${applicationId}`,
    {
      method: "PATCH",
      headers: headers(),
      body: JSON.stringify({ status: "accepted", response }),
    },
  );
  if (!res.ok) throw new Error(`acceptApplication failed: ${res.status}`);
  return res.json();
}

export async function releaseEscrow(escrowId: string) {
  const res = await fetch(`${BASE_URL}/escrow/${escrowId}/release`, {
    method: "POST",
    headers: headers(),
  });
  if (!res.ok) throw new Error(`releaseEscrow failed: ${res.status}`);
  return res.json();
}
