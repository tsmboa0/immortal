"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Cpu, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { CUSTOM_MODEL_PROVIDER, customModelId } from "@/lib/operator-models";

interface ModelOption {
  modelId: string;
  provider: string;
  providerLabel: string;
  model: string;
  label: string;
  workerSupported: boolean;
  isCustom?: boolean;
}

interface ActiveModel {
  modelId: string;
  label: string;
  provider: string;
  workerSupported: boolean;
}

export function ModelSelectorPill() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [active, setActive] = useState<ActiveModel | null>(null);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customModel, setCustomModel] = useState("");
  const [customApiKey, setCustomApiKey] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/models/select");
      if (!res.ok) return;
      const data = await res.json();
      setModels(data.models ?? []);
      setActive(data.active ?? null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setShowCustomForm(false);
        setCustomError(null);
      }
    };
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [open]);

  const selectModel = async (modelId: string) => {
    setSaving(true);
    try {
      const res = await fetch("/api/models/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelId }),
      });
      if (res.ok) {
        const data = await res.json();
        setActive({
          modelId,
          label: data.active.label,
          provider: data.active.provider,
          workerSupported: data.active.workerSupported,
        });
        await load();
      }
    } finally {
      setSaving(false);
      setOpen(false);
      setShowCustomForm(false);
    }
  };

  const saveCustomModel = async () => {
    const model = customModel.trim();
    if (!model) {
      setCustomError("Enter a model name.");
      return;
    }
    if (!customApiKey.trim()) {
      setCustomError("API key is required.");
      return;
    }

    setSaving(true);
    setCustomError(null);
    try {
      const res = await fetch("/api/models/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelId: customModelId(model),
          provider: CUSTOM_MODEL_PROVIDER,
          model,
          apiKey: customApiKey.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCustomError(data.error ?? "Failed to save custom model");
        return;
      }
      setActive({
        modelId: customModelId(model),
        label: model,
        provider: CUSTOM_MODEL_PROVIDER,
        workerSupported: false,
      });
      setCustomModel("");
      setCustomApiKey("");
      setShowCustomForm(false);
      setOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const catalogModels = models.filter((m) => !m.isCustom);
  const customModels = models.filter((m) => m.isCustom);

  const grouped = catalogModels.reduce<Record<string, ModelOption[]>>((acc, m) => {
    if (!acc[m.providerLabel]) acc[m.providerLabel] = [];
    acc[m.providerLabel].push(m);
    return acc;
  }, {});

  return (
    <div ref={rootRef} className="relative mt-auto pt-5" data-tour="operator-model">
      <p className="mb-2 text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
        Operator model
      </p>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={loading || saving}
        className={cn(
          "inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-left text-xs transition-colors",
          "border-[#65D8FF]/25 bg-[#65D8FF]/[0.08] text-[#65D8FF] hover:bg-[#65D8FF]/[0.12]",
          (loading || saving) && "opacity-60",
        )}
      >
        {saving ? (
          <Loader2 className="size-3.5 shrink-0 animate-spin" />
        ) : (
          <Cpu className="size-3.5 shrink-0" />
        )}
        <span className="truncate font-medium">
          {loading ? "Loading…" : (active?.label ?? "Select model")}
        </span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 opacity-70 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>

      {active && !active.workerSupported && (
        <p className="mt-1.5 text-[10px] text-zinc-500">
          Worker cycles use OpenAI today — add provider keys in Settings → Models
          for full support.
        </p>
      )}

      {open && (
        <div className="absolute bottom-full left-0 z-30 mb-2 max-h-80 w-72 overflow-y-auto rounded-xl border border-white/10 bg-[#0c0c0e] py-1 shadow-xl">
          {Object.entries(grouped).map(([providerLabel, items]) => (
            <div key={providerLabel}>
              <p className="px-3 py-1.5 text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                {providerLabel}
              </p>
              {items.map((m) => (
                <button
                  key={m.modelId}
                  type="button"
                  onClick={() => selectModel(m.modelId)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-white/[0.06]",
                    active?.modelId === m.modelId && "bg-[#F6B317]/10 text-[#FFD970]",
                  )}
                >
                  <span>{m.label}</span>
                  {!m.workerSupported && (
                    <span className="shrink-0 text-[10px] text-zinc-600">
                      preview
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))}

          {(customModels.length > 0 || showCustomForm) && (
            <div>
              <p className="px-3 py-1.5 text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                Others
              </p>
              {customModels.map((m) => (
                <button
                  key={m.modelId}
                  type="button"
                  onClick={() => selectModel(m.modelId)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-white/[0.06]",
                    active?.modelId === m.modelId && "bg-[#F6B317]/10 text-[#FFD970]",
                  )}
                >
                  <span className="truncate font-mono">{m.label}</span>
                  <span className="shrink-0 text-[10px] text-zinc-600">custom</span>
                </button>
              ))}
            </div>
          )}

          {showCustomForm ? (
            <div className="border-t border-white/[0.06] px-3 py-3">
              <p className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                Custom model
              </p>
              <input
                type="text"
                placeholder="Model name"
                value={customModel}
                onChange={(e) => setCustomModel(e.target.value)}
                className="mt-2 w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-zinc-200 outline-none focus:border-[#65D8FF]/40"
              />
              <input
                type="password"
                placeholder="API key"
                value={customApiKey}
                onChange={(e) => setCustomApiKey(e.target.value)}
                className="mt-2 w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-zinc-200 outline-none focus:border-[#65D8FF]/40"
              />
              {customError && (
                <p className="mt-1.5 text-[10px] text-red-400">{customError}</p>
              )}
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={saveCustomModel}
                  disabled={saving}
                  className="flex-1 rounded-lg bg-[#65D8FF]/15 py-1.5 text-xs font-medium text-[#65D8FF] hover:bg-[#65D8FF]/20 disabled:opacity-50"
                >
                  {saving ? "Saving…" : "Use model"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCustomForm(false);
                    setCustomError(null);
                  }}
                  className="rounded-lg px-2 py-1.5 text-xs text-zinc-500 hover:text-zinc-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowCustomForm(true)}
              className="flex w-full items-center justify-between gap-2 border-t border-white/[0.06] px-3 py-2.5 text-left text-xs text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-200"
            >
              <span>Others — custom model…</span>
              <span className="text-[10px] text-zinc-600">+</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
