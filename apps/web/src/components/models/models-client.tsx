"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bot,
  Cpu,
  KeyRound,
  Sparkles,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Field,
  SectionCard,
  StatPill,
  inputClass,
  selectClass,
} from "@/components/ui/platform-form";
import { cn } from "@/lib/utils";
import { cardAccentClass } from "@/lib/card-accents";

const PROVIDERS = {
  groq: {
    label: "Groq",
    description: "Fast inference — GPT-OSS, Llama, Qwen. Platform fallback when OpenAI is limited.",
    models: [
      { id: "openai/gpt-oss-20b", label: "GPT-OSS 20B (default)" },
      { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B" },
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B" },
      { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant" },
      { id: "meta-llama/llama-4-scout-17b-16e-instruct", label: "Llama 4 Scout 17B" },
      { id: "qwen/qwen3-32b", label: "Qwen3 32B" },
      { id: "qwen/qwen3.6-27b", label: "Qwen3.6 27B" },
      { id: "groq/compound", label: "Groq Compound" },
      { id: "groq/compound-mini", label: "Groq Compound Mini" },
      { id: "openai/gpt-oss-safeguard-20b", label: "GPT-OSS Safeguard 20B" },
      { id: "meta-llama/llama-prompt-guard-2-22m", label: "Llama Prompt Guard 22M" },
      { id: "meta-llama/llama-prompt-guard-2-86m", label: "Llama Prompt Guard 86M" },
    ],
  },
  openai: {
    label: "OpenAI",
    description: "GPT-4o and reasoning models. BYOK or platform credits.",
    models: [
      { id: "gpt-4o", label: "GPT-4o" },
      { id: "gpt-5.4-mini", label: "GPT-5.4 Mini" },
      { id: "gpt-4.1", label: "GPT-4.1" },
      { id: "o3-mini", label: "o3-mini" },
    ],
  },
  anthropic: {
    label: "Anthropic",
    description: "Claude models for long-context reasoning.",
    models: [
      { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4" },
      { id: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku" },
    ],
  },
  platform: {
    label: "Immortal",
    description: "Included default model — credits deducted per cycle.",
    models: [{ id: "immortal-default", label: "Immortal Default" }],
  },
  others: {
    label: "Others",
    description: "Any provider — enter the exact model ID and your API key.",
    models: [],
    custom: true,
  },
} as const;

type ProviderKey = keyof typeof PROVIDERS;
const CUSTOM_PROVIDER = "custom";

interface ModelConfig {
  id: string;
  provider: string;
  model: string | null;
  temperature: number;
  maxTokens: number;
  topP: number;
  frequencyPenalty: number;
  presencePenalty: number;
  isDefault: boolean;
  hasApiKey: boolean;
}

function SliderField({
  label,
  description,
  value,
  min,
  max,
  step,
  onChange,
  display,
}: {
  label: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  display?: string;
}) {
  return (
    <Field label={label} description={description}>
      <div className="flex items-center gap-4">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/10 accent-[#F6B317]"
        />
        <span className="w-12 shrink-0 text-right font-mono text-sm text-[#FFD970]">
          {display ?? value}
        </span>
      </div>
    </Field>
  );
}

export function ModelsClient() {
  const [configs, setConfigs] = useState<ModelConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [provider, setProvider] = useState<ProviderKey>("groq");
  const [model, setModel] = useState<string>(PROVIDERS.groq.models[0].id);
  const [apiKey, setApiKey] = useState("");
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(4096);
  const [topP, setTopP] = useState(1);
  const [frequencyPenalty, setFrequencyPenalty] = useState(0);
  const [presencePenalty, setPresencePenalty] = useState(0);
  const [isDefault, setIsDefault] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isCustomProvider = provider === "others";

  const load = useCallback(() => {
    return fetch("/api/models")
      .then(async (r) => {
        if (!r.ok) {
          const body = await r.json().catch(() => ({}));
          throw new Error(body.error ?? "Failed to load models");
        }
        return r.json();
      })
      .then((d) => {
        setConfigs(d.configs ?? []);
        setLoading(false);
        setError(null);
      })
      .catch((e: Error) => {
        setLoading(false);
        setError(e.message);
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setEditingId(null);
    setProvider("groq");
    setModel(PROVIDERS.groq.models[0].id);
    setApiKey("");
    setTemperature(0.7);
    setMaxTokens(4096);
    setTopP(1);
    setFrequencyPenalty(0);
    setPresencePenalty(0);
    setIsDefault(configs.length === 0);
    setError(null);
  };

  const loadConfig = (c: ModelConfig) => {
    setEditingId(c.id);
    if (c.provider === CUSTOM_PROVIDER) {
      setProvider("others");
      setModel(c.model ?? "");
    } else {
      setProvider(
        (c.provider as ProviderKey) in PROVIDERS
          ? (c.provider as ProviderKey)
          : "openai",
      );
      setModel(c.model ?? PROVIDERS.openai.models[0].id);
    }
    setApiKey("");
    setTemperature(c.temperature);
    setMaxTokens(c.maxTokens);
    setTopP(c.topP);
    setFrequencyPenalty(c.frequencyPenalty);
    setPresencePenalty(c.presencePenalty);
    setIsDefault(c.isDefault);
    setError(null);
  };

  const save = async () => {
    if (isCustomProvider && !model.trim()) {
      setError("Enter a model name for custom configuration.");
      return;
    }
    if (isCustomProvider && !apiKey.trim() && !editingId) {
      setError("API key is required for custom models.");
      return;
    }

    setSaving(true);
    setSaved(false);
    setError(null);
    const payload = {
      provider: isCustomProvider ? CUSTOM_PROVIDER : provider,
      model: isCustomProvider ? model.trim() : model,
      apiKey: apiKey || undefined,
      temperature,
      maxTokens,
      topP,
      frequencyPenalty,
      presencePenalty,
      isDefault,
    };

    const res = await fetch("/api/models", {
      method: editingId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editingId ? { id: editingId, ...payload } : payload),
    });

    setSaving(false);
    if (res.ok) {
      setSaved(true);
      setApiKey("");
      await load();
      if (!editingId) resetForm();
      setTimeout(() => setSaved(false), 2500);
    } else {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Failed to save configuration");
    }
  };

  const defaultConfig = configs.find((c) => c.isDefault);

  return (
    <div className="space-y-8">
      {/* Stats row */}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatPill label="Configured providers" value={configs.length} accent="cyan" />
        <StatPill
          label="Default model"
          value={defaultConfig?.model ?? defaultConfig?.provider ?? "—"}
          accent="gold"
        />
        <StatPill
          label="Temperature"
          value={defaultConfig?.temperature?.toFixed(1) ?? "0.7"}
          accent="violet"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        {/* Editor */}
        <SectionCard
          accent="cyan"
          title={editingId ? "Edit configuration" : "New model configuration"}
          description="Provider, model name, sampling parameters, and optional BYOK API key."
        >
          <div className="space-y-6">
            {/* Provider picker */}
            <Field label="Provider" description="Who hosts the LLM inference.">
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {(Object.entries(PROVIDERS) as [ProviderKey, (typeof PROVIDERS)[ProviderKey]][]).map(
                  ([key, p]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setProvider(key);
                        if ("custom" in p && p.custom) {
                          setModel("");
                        } else {
                          setModel(p.models[0]?.id ?? "");
                        }
                      }}
                      className={cn(
                        "rounded-lg border px-3 py-3 text-left transition-colors",
                        provider === key
                          ? "border-[#F6B317]/45 bg-[#F6B317]/10"
                          : "border-white/10 bg-white/[0.03] hover:border-white/20",
                      )}
                    >
                      <p
                        className={cn(
                          "text-sm font-semibold",
                          provider === key ? "text-[#FFD970]" : "text-white",
                        )}
                      >
                        {p.label}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
                        {p.description}
                      </p>
                    </button>
                  ),
                )}
              </div>
            </Field>

            <Field label="Model name" description="Exact model identifier sent to the provider API.">
              {isCustomProvider ? (
                <input
                  type="text"
                  placeholder="e.g. my-provider/my-model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className={inputClass}
                />
              ) : (
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className={selectClass}
                >
                  {PROVIDERS[provider].models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            <div className="grid gap-5 sm:grid-cols-2">
              <SliderField
                label="Temperature"
                description="Higher = more creative. Lower = more deterministic."
                value={temperature}
                min={0}
                max={2}
                step={0.1}
                onChange={setTemperature}
                display={temperature.toFixed(1)}
              />
              <SliderField
                label="Top P"
                description="Nucleus sampling cutoff."
                value={topP}
                min={0}
                max={1}
                step={0.05}
                onChange={setTopP}
                display={topP.toFixed(2)}
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Max tokens" description="Maximum response length per call.">
                <input
                  type="number"
                  min={256}
                  max={128000}
                  step={256}
                  value={maxTokens}
                  onChange={(e) => setMaxTokens(parseInt(e.target.value, 10))}
                  className={inputClass}
                />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Freq. penalty">
                  <input
                    type="number"
                    min={0}
                    max={2}
                    step={0.1}
                    value={frequencyPenalty}
                    onChange={(e) => setFrequencyPenalty(parseFloat(e.target.value))}
                    className={inputClass}
                  />
                </Field>
                <Field label="Presence penalty">
                  <input
                    type="number"
                    min={0}
                    max={2}
                    step={0.1}
                    value={presencePenalty}
                    onChange={(e) => setPresencePenalty(parseFloat(e.target.value))}
                    className={inputClass}
                  />
                </Field>
              </div>
            </div>

            {(provider !== "platform" || isCustomProvider) && (
              <Field
                label="API key (BYOK)"
                description={
                  isCustomProvider
                    ? "Required for custom models — stored encrypted server-side."
                    : "Bring your own key — stored encrypted server-side. Leave blank to keep existing."
                }
              >
                <div className="relative">
                  <KeyRound className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-600" />
                  <input
                    type="password"
                    placeholder={editingId ? "••••••••••••••••" : "sk-…"}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className={cn(inputClass, "pl-10 font-mono")}
                  />
                </div>
              </Field>
            )}

            <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3">
              <div>
                <p className="text-sm font-medium text-white">Set as default</p>
                <p className="text-xs text-zinc-500">
                  Used for all agent cycles unless overridden per agent.
                </p>
              </div>
              <Switch checked={isDefault} onCheckedChange={setIsDefault} />
            </div>

            {error && (
              <p className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {error}
              </p>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <Button
                onClick={save}
                disabled={saving}
                className="h-10 bg-gradient-to-r from-[#FFD970] to-[#F6B317] px-6 text-sm font-semibold text-[#050505] hover:brightness-110"
              >
                {saving ? "Saving…" : saved ? "Saved ✓" : editingId ? "Update config" : "Save config"}
              </Button>
              {editingId && (
                <Button
                  variant="outline"
                  onClick={resetForm}
                  className="h-10 border-white/12 text-sm"
                >
                  Cancel edit
                </Button>
              )}
            </div>
          </div>
        </SectionCard>

        {/* Saved configs */}
        <div className="space-y-4">
          <SectionCard
            accent="gold"
            title="Saved configurations"
            description="Click a config to edit. Default is used at runtime."
          >
            {loading ? (
              <p className="text-sm text-zinc-500">Loading…</p>
            ) : configs.length === 0 ? (
              <div className="py-6 text-center">
                <Cpu className="mx-auto size-8 text-zinc-600" />
                <p className="mt-3 text-sm text-zinc-500">No configs yet.</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {configs.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => loadConfig(c)}
                      className={cn(
                        "w-full rounded-lg border px-4 py-3 text-left transition-colors",
                        editingId === c.id
                          ? "border-[#F6B317]/40 bg-[#F6B317]/10"
                          : "border-white/10 bg-white/[0.03] hover:border-white/20",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-zinc-200 capitalize">
                          {c.provider === CUSTOM_PROVIDER ? "Others" : c.provider}
                        </span>
                        {c.isDefault && (
                          <span className="rounded-md bg-[#F6B317]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FFD970] uppercase">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-zinc-500">
                        {c.model ?? "—"}
                      </p>
                      <p className="mt-1.5 text-[11px] text-zinc-600">
                        temp {c.temperature} · {c.maxTokens} tokens
                        {c.hasApiKey && " · BYOK"}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <div className={cn("rounded-xl border bg-[#65D8FF]/5 p-4", cardAccentClass("cyan"))}>
            <div className="flex gap-3">
              <Sparkles className="size-5 shrink-0 text-[#65D8FF]" />
              <div>
                <p className="text-sm font-medium text-zinc-200">Platform credits</p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                  Use Immortal default to skip BYOK. Each cycle deducts credits
                  based on token usage and model tier.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* How it works */}
      <SectionCard accent="gold" title="How models power your agents">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              icon: Bot,
              title: "Per-cycle reasoning",
              text: "Each autonomous cycle calls your default model to decide actions.",
              accent: "gold" as const,
            },
            {
              icon: Zap,
              title: "BYOK saves credits",
              text: "Your API key bypasses platform credit deduction entirely.",
              accent: "cyan" as const,
            },
            {
              icon: Cpu,
              title: "Tune carefully",
              text: "Lower temperature for trading; higher for creative domains.",
              accent: "violet" as const,
            },
          ].map(({ icon: Icon, title, text, accent }) => (
            <div
              key={title}
              className={cn(
                "rounded-lg border bg-white/[0.02] p-4",
                cardAccentClass(accent),
              )}
            >
              <Icon className="size-5 text-[#FFD970]" />
              <p className="mt-2 text-sm font-medium text-zinc-200">{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-500">{text}</p>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
