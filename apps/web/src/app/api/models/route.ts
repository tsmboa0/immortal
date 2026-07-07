import { prisma } from "@immortal/db";
import { encryptSecret } from "@immortal/shared";
import { getCreatorSession } from "@/lib/session";

const MODEL_DEFAULTS = {
  temperature: 0.7,
  maxTokens: 4096,
  topP: 1.0,
  frequencyPenalty: 0,
  presencePenalty: 0,
} as const;

export async function GET() {
  const creator = await getCreatorSession();
  if (!creator) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const configs = await prisma.modelConfig.findMany({
    where: { creatorId: creator.id },
    orderBy: { updatedAt: "desc" },
  });

  return Response.json({
    configs: configs.map((c) => ({
      id: c.id,
      provider: c.provider,
      model: c.model,
      temperature: c.temperature,
      maxTokens: c.maxTokens,
      topP: c.topP,
      frequencyPenalty: c.frequencyPenalty,
      presencePenalty: c.presencePenalty,
      isDefault: c.isDefault,
      hasApiKey: Boolean(c.encryptedApiKey),
    })),
  });
}

export async function POST(request: Request) {
  const creator = await getCreatorSession();
  if (!creator) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const {
    provider,
    model,
    apiKey,
    temperature,
    maxTokens,
    topP,
    frequencyPenalty,
    presencePenalty,
    isDefault,
  } = body;

  if (!provider) return Response.json({ error: "provider required" }, { status: 400 });

  if (provider === "custom") {
    if (!model?.trim()) {
      return Response.json({ error: "model name required for custom provider" }, { status: 400 });
    }
    if (!apiKey?.trim()) {
      return Response.json({ error: "API key required for custom provider" }, { status: 400 });
    }
  }

  if (isDefault) {
    await prisma.modelConfig.updateMany({
      where: { creatorId: creator.id },
      data: { isDefault: false },
    });
  }

  const config = await prisma.modelConfig.create({
    data: {
      creatorId: creator.id,
      provider,
      model: model?.trim() ?? null,
      encryptedApiKey: apiKey ? encryptSecret(apiKey) : null,
      temperature: temperature ?? MODEL_DEFAULTS.temperature,
      maxTokens: maxTokens ?? MODEL_DEFAULTS.maxTokens,
      topP: topP ?? MODEL_DEFAULTS.topP,
      frequencyPenalty: frequencyPenalty ?? MODEL_DEFAULTS.frequencyPenalty,
      presencePenalty: presencePenalty ?? MODEL_DEFAULTS.presencePenalty,
      isDefault: Boolean(isDefault),
    },
  });

  return Response.json({
    config: {
      id: config.id,
      provider: config.provider,
      model: config.model,
      isDefault: config.isDefault,
    },
  });
}

export async function PUT(request: Request) {
  const creator = await getCreatorSession();
  if (!creator) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const { id, ...updates } = body;
  if (!id) return Response.json({ error: "id required" }, { status: 400 });

  const existing = await prisma.modelConfig.findFirst({
    where: { id, creatorId: creator.id },
  });
  if (!existing) return Response.json({ error: "Not found" }, { status: 404 });

  if (updates.isDefault) {
    await prisma.modelConfig.updateMany({
      where: { creatorId: creator.id },
      data: { isDefault: false },
    });
  }

  const data: Record<string, unknown> = {};
  if ("provider" in updates) data.provider = updates.provider;
  if ("model" in updates) data.model = updates.model?.trim() ?? null;
  if ("apiKey" in updates && updates.apiKey)
    data.encryptedApiKey = encryptSecret(updates.apiKey as string);
  if ("temperature" in updates) data.temperature = updates.temperature;
  if ("maxTokens" in updates) data.maxTokens = updates.maxTokens;
  if ("topP" in updates) data.topP = updates.topP;
  if ("frequencyPenalty" in updates) data.frequencyPenalty = updates.frequencyPenalty;
  if ("presencePenalty" in updates) data.presencePenalty = updates.presencePenalty;
  if ("isDefault" in updates) data.isDefault = updates.isDefault;

  const config = await prisma.modelConfig.update({
    where: { id },
    data,
  });

  return Response.json({ config: { id: config.id, provider: config.provider } });
}
