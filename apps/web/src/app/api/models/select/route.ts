import { prisma } from "@immortal/db";
import { encryptSecret } from "@immortal/shared";
import { getCreatorSession } from "@/lib/session";
import {
  CUSTOM_MODEL_PROVIDER,
  customModelId,
  DEFAULT_OPERATOR_MODEL,
  findOperatorModel,
  OPERATOR_MODELS,
} from "@/lib/operator-models";

function catalogModels() {
  return OPERATOR_MODELS.map((m) => ({
    modelId: `${m.provider}:${m.model}`,
    provider: m.provider,
    providerLabel: m.providerLabel,
    model: m.model,
    label: m.label,
    workerSupported: m.workerSupported,
    isCustom: false,
  }));
}

export async function POST(request: Request) {
  const creator = await getCreatorSession();
  if (!creator) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { provider, model, modelId, apiKey } = body;

  let resolvedProvider = provider as string | undefined;
  let resolvedModel = model as string | undefined;

  if (typeof modelId === "string" && modelId.includes(":")) {
    if (modelId.startsWith(`${CUSTOM_MODEL_PROVIDER}:`)) {
      resolvedProvider = CUSTOM_MODEL_PROVIDER;
      resolvedModel = modelId.slice(CUSTOM_MODEL_PROVIDER.length + 1);
    } else {
      const entry = OPERATOR_MODELS.find(
        (m) => `${m.provider}:${m.model}` === modelId,
      );
      if (entry) {
        resolvedProvider = entry.provider;
        resolvedModel = entry.model;
      }
    }
  }

  if (!resolvedProvider || !resolvedModel?.trim()) {
    return Response.json(
      { error: "provider and model required" },
      { status: 400 },
    );
  }

  resolvedModel = resolvedModel.trim();
  const isCustom = resolvedProvider === CUSTOM_MODEL_PROVIDER;

  if (isCustom && !apiKey?.trim()) {
    const existingWithKey = await prisma.modelConfig.findFirst({
      where: {
        creatorId: creator.id,
        provider: CUSTOM_MODEL_PROVIDER,
        model: resolvedModel,
        encryptedApiKey: { not: null },
      },
    });
    if (!existingWithKey) {
      return Response.json(
        { error: "API key required for custom model" },
        { status: 400 },
      );
    }
  }

  const catalogEntry = isCustom
    ? null
    : findOperatorModel(resolvedProvider, resolvedModel);
  if (!isCustom && !catalogEntry) {
    return Response.json({ error: "Unknown model selection" }, { status: 400 });
  }

  const existing = await prisma.modelConfig.findFirst({
    where: {
      creatorId: creator.id,
      provider: resolvedProvider,
      model: resolvedModel,
    },
  });

  const siblingWithKey = await prisma.modelConfig.findFirst({
    where: {
      creatorId: creator.id,
      provider: resolvedProvider,
      encryptedApiKey: { not: null },
    },
    orderBy: { updatedAt: "desc" },
  });

  await prisma.modelConfig.updateMany({
    where: { creatorId: creator.id },
    data: { isDefault: false },
  });

  let config;
  if (existing) {
    config = await prisma.modelConfig.update({
      where: { id: existing.id },
      data: {
        isDefault: true,
        ...(apiKey?.trim()
          ? { encryptedApiKey: encryptSecret(apiKey.trim()) }
          : {}),
      },
    });
  } else {
    config = await prisma.modelConfig.create({
      data: {
        creatorId: creator.id,
        provider: resolvedProvider,
        model: resolvedModel,
        isDefault: true,
        encryptedApiKey: apiKey?.trim()
          ? encryptSecret(apiKey.trim())
          : (siblingWithKey?.encryptedApiKey ?? null),
        temperature: 0.7,
        maxTokens: 4096,
      },
    });
  }

  const label = isCustom ? resolvedModel : catalogEntry!.label;
  const workerSupported = isCustom
    ? false
    : catalogEntry!.workerSupported;

  return Response.json({
    ok: true,
    active: {
      provider: config.provider,
      model: config.model,
      modelId: isCustom
        ? customModelId(resolvedModel)
        : `${resolvedProvider}:${resolvedModel}`,
      label,
      workerSupported,
    },
  });
}

export async function GET() {
  const creator = await getCreatorSession();
  if (!creator) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const defaultConfig =
    (await prisma.modelConfig.findFirst({
      where: { creatorId: creator.id, isDefault: true },
    })) ??
    (await prisma.modelConfig.findFirst({
      where: { creatorId: creator.id },
      orderBy: { updatedAt: "desc" },
    }));

  const customConfigs = await prisma.modelConfig.findMany({
    where: { creatorId: creator.id, provider: CUSTOM_MODEL_PROVIDER },
    orderBy: { updatedAt: "desc" },
  });

  const fallback = DEFAULT_OPERATOR_MODEL;
  const provider = defaultConfig?.provider ?? fallback.provider;
  const model = defaultConfig?.model ?? fallback.model;
  const catalogEntry = findOperatorModel(provider, model);
  const isCustomActive = provider === CUSTOM_MODEL_PROVIDER;

  const customOptions = customConfigs
    .filter((c) => c.model)
    .map((c) => ({
      modelId: customModelId(c.model!),
      provider: CUSTOM_MODEL_PROVIDER,
      providerLabel: "Others",
      model: c.model!,
      label: c.model!,
      workerSupported: false,
      isCustom: true,
    }));

  return Response.json({
    active: {
      provider,
      model,
      modelId: isCustomActive
        ? customModelId(model!)
        : `${provider}:${model}`,
      label: isCustomActive ? model! : (catalogEntry?.label ?? model),
      workerSupported: isCustomActive
        ? false
        : (catalogEntry?.workerSupported ??
          (provider === "openai" || provider === "groq")),
    },
    models: [...catalogModels(), ...customOptions],
  });
}
