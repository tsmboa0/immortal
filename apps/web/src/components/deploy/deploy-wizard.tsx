"use client";

import { useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Rocket,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { useClickRef } from "@/components/providers/click-provider";
import {
  MODULE_CAPABILITIES,
  defaultCapabilitiesForDeploy,
} from "@/lib/agent-capabilities";

const DOMAINS = [
  {
    value: "DEFI" as const,
    label: "DeFi",
    description: "Yield, liquidity, and protocol opportunities on Casper.",
  },
  {
    value: "TRADER" as const,
    label: "Trader",
    description: "Market signals, swaps, and position management.",
  },
  {
    value: "FOUNDER" as const,
    label: "Founder",
    description: "Ship products, deploy contracts, and grow ecosystems.",
  },
  {
    value: "RESEARCH" as const,
    label: "Research",
    description: "Deep scans, reports, and intelligence gathering.",
  },
  {
    value: "CREATOR" as const,
    label: "Creator",
    description: "Content, community, and brand-building workflows.",
  },
];

const MODES = [
  {
    value: "CONSERVATIVE" as const,
    label: "Conservative",
    description: "6h rest between bursts. Acts only on strong signals.",
    sleep: "6h rest",
    cycles: 19,
  },
  {
    value: "MODERATE" as const,
    label: "Moderate",
    description: "4h rest between bursts. Balanced action vs observation.",
    sleep: "4h rest",
    cycles: 28,
  },
  {
    value: "AGGRESSIVE" as const,
    label: "Aggressive",
    description: "1.5h rest between bursts. Requires action every cycle.",
    sleep: "1.5h rest",
    cycles: 67,
  },
];

const CAPABILITIES = MODULE_CAPABILITIES.map((c) => ({
  key: c.key as "research" | "marketplace" | "trader" | "workforce",
  label: c.label,
  description: c.description,
}));

const WIZARD_STEPS = [
  {
    id: "name",
    title: "Name",
    description:
      "Choose a memorable name. This is how your agent appears across Immortal.",
  },
  {
    id: "mission",
    title: "Mission",
    description:
      "Define what success looks like. Your agent optimizes every cycle toward this goal.",
  },
  {
    id: "domain",
    title: "Domain",
    description:
      "Pick the primary specialty. This shapes default skills and opportunity filters.",
  },
  {
    id: "mode",
    title: "Operating mode",
    description:
      "Set how often your agent rests between work bursts and how assertively it acts.",
  },
  {
    id: "capabilities",
    title: "Capabilities",
    description:
      "Enable the modules your agent can use. You can adjust these later in settings.",
  },
  {
    id: "profile",
    title: "Profile image",
    description:
      "Upload an avatar for your agent. PNG or JPG, up to 2 MB. Optional but recommended.",
  },
  {
    id: "telegram",
    title: "Telegram (optional)",
    description:
      "Link Telegram to chat with your agent and receive cycle summaries. Not required to deploy.",
  },
  {
    id: "nextOfKin",
    title: "Next of kin",
    description:
      "Fallback Casper wallet for swept earnings if your primary wallet is unreachable. Optional but recommended.",
  },
  {
    id: "deploy",
    title: "Review & deploy",
    description:
      "Confirm your configuration, then register the agent on Casper Testnet.",
  },
];

interface DeployWizardProps {
  creatorId: string;
  initialTelegramUsername?: string | null;
  initialNextOfKin?: string | null;
  onClose: () => void;
  onDeployed: (result: {
    registryTxHash: string;
    agentName: string;
  }) => void | Promise<void>;
}

const inputClass =
  "w-full rounded-lg border border-white/12 bg-white/[0.04] px-4 py-3 text-base text-white outline-none placeholder:text-zinc-600 focus:border-[#F6B317]/45 focus:ring-2 focus:ring-[#F6B317]/15";

function normalizeTelegramUsername(raw: string) {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return trimmed.startsWith("@") ? trimmed : `@${trimmed}`;
}

function isValidTelegramUsername(username: string) {
  return /^@[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(username);
}

export function DeployWizard({
  initialTelegramUsername,
  initialNextOfKin,
  onClose,
  onDeployed,
}: DeployWizardProps) {
  const { publicKey, sendTransaction } = useClickRef();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [profilePreview, setProfilePreview] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    mission: "",
    domain: "DEFI" as (typeof DOMAINS)[number]["value"],
    mode: "MODERATE" as (typeof MODES)[number]["value"],
    capabilities: defaultCapabilitiesForDeploy(),
    profileImageUrl: "",
    telegramUsername: initialTelegramUsername ?? "",
    nextOfKinPublicKey: initialNextOfKin ?? "",
  });

  const currentStep = WIZARD_STEPS[step];
  const update = (patch: Partial<typeof form>) =>
    setForm((f) => ({ ...f, ...patch }));

  const uploadProfile = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      setError("Image must be 2 MB or smaller.");
      return;
    }
    if (!file.type.startsWith("image/")) {
      setError("Please select a PNG or JPG image.");
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/upload/agent-avatar", {
        method: "POST",
        body,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      update({ profileImageUrl: data.url });
      setProfilePreview(URL.createObjectURL(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const saveTelegramUsername = async () => {
    const username = normalizeTelegramUsername(form.telegramUsername);
    if (!isValidTelegramUsername(username)) {
      setError("Enter a valid Telegram username like @yourname");
      return false;
    }
    const res = await fetch("/api/settings/creator", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ telegramUsername: username }),
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error ?? "Failed to save Telegram username");
      return false;
    }
    update({ telegramUsername: username });
    return true;
  };

  const canContinue = () => {
    switch (currentStep.id) {
      case "name":
        return form.name.trim().length >= 2;
      case "mission":
        return form.mission.trim().length >= 10;
      case "domain":
      case "mode":
      case "capabilities":
      case "profile":
        return true;
      case "telegram":
        return true;
      case "nextOfKin":
        return true;
      case "deploy":
        return true;
      default:
        return false;
    }
  };

  const next = async () => {
    setError(null);
    if (currentStep.id === "telegram") {
      const username = normalizeTelegramUsername(form.telegramUsername);
      if (username && isValidTelegramUsername(username)) {
        setLoading(true);
        const ok = await saveTelegramUsername();
        setLoading(false);
        if (!ok) return;
      }
    }
    if (currentStep.id === "nextOfKin" && form.nextOfKinPublicKey.trim()) {
      setLoading(true);
      const res = await fetch("/api/settings/creator", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nextOfKinPublicKey: form.nextOfKinPublicKey.trim(),
        }),
      });
      setLoading(false);
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Failed to save next of kin wallet");
        return;
      }
    }
    setStep((s) => Math.min(s + 1, WIZARD_STEPS.length - 1));
  };

  const back = () => {
    setError(null);
    setStep((s) => Math.max(s - 1, 0));
  };

  const deploy = async () => {
    if (!publicKey) {
      setError("Connect your CSPR.click wallet before deploying.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const username = normalizeTelegramUsername(form.telegramUsername);

      const prepareRes = await fetch("/api/agents/deploy/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          telegramUsername: username || undefined,
          nextOfKinPublicKey: form.nextOfKinPublicKey.trim() || undefined,
        }),
      });
      const prepared = await prepareRes.json();
      if (!prepareRes.ok) {
        throw new Error(prepared.error ?? "Prepare failed");
      }

      const sendResult = await sendTransaction(
        prepared.unsignedTransaction,
        publicKey,
      );
      if (!sendResult || sendResult.cancelled) {
        throw new Error("On-chain registration was cancelled in your wallet.");
      }
      if (sendResult.error) {
        throw new Error(sendResult.error);
      }

      const registryTxHash =
        sendResult.transactionHash ?? sendResult.deployHash ?? null;
      if (!registryTxHash) {
        throw new Error("Wallet did not return a transaction hash.");
      }

      const completeRes = await fetch("/api/agents/deploy/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: prepared.agentId,
          registryTxHash,
        }),
      });
      const completed = await completeRes.json();
      if (!completeRes.ok) {
        throw new Error(completed.error ?? "Failed to finalize deploy");
      }

      onDeployed({
        registryTxHash,
        agentName: form.name.trim(),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Deploy failed");
    } finally {
      setLoading(false);
    }
  };

  const renderStepContent = () => {
    switch (currentStep.id) {
      case "name":
        return (
          <input
            className={inputClass}
            placeholder="e.g. Atlas, Nova, Sentinel"
            value={form.name}
            onChange={(e) => update({ name: e.target.value })}
            autoFocus
          />
        );
      case "mission":
        return (
          <textarea
            className={cn(inputClass, "min-h-36 resize-none leading-relaxed")}
            placeholder="Example: Maximize Testnet CSPR yield while staying within a 5 CSPR daily spend cap."
            value={form.mission}
            onChange={(e) => update({ mission: e.target.value })}
            autoFocus
          />
        );
      case "domain":
        return (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {DOMAINS.map((d) => (
              <button
                key={d.value}
                type="button"
                onClick={() => update({ domain: d.value })}
                className={cn(
                  "rounded-lg border px-4 py-3.5 text-left transition-colors",
                  form.domain === d.value
                    ? "border-[#F6B317]/45 bg-[#F6B317]/10"
                    : "border-white/10 bg-white/[0.03] hover:border-white/20",
                )}
              >
                <p
                  className={cn(
                    "text-sm font-semibold",
                    form.domain === d.value ? "text-[#FFD970]" : "text-white",
                  )}
                >
                  {d.label}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                  {d.description}
                </p>
              </button>
            ))}
          </div>
        );
      case "mode":
        return (
          <div className="space-y-2.5">
            {MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                onClick={() => update({ mode: m.value })}
                className={cn(
                  "flex w-full items-start justify-between gap-4 rounded-lg border px-4 py-3.5 text-left transition-colors",
                  form.mode === m.value
                    ? "border-[#F6B317]/45 bg-[#F6B317]/10"
                    : "border-white/10 bg-white/[0.03] hover:border-white/20",
                )}
              >
                <div>
                  <p
                    className={cn(
                      "text-sm font-semibold",
                      form.mode === m.value ? "text-[#FFD970]" : "text-white",
                    )}
                  >
                    {m.label}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                    {m.description}
                  </p>
                </div>
                <span className="shrink-0 rounded-md bg-black/30 px-2 py-1 font-mono text-xs text-zinc-400">
                  {m.sleep}
                </span>
              </button>
            ))}
          </div>
        );
      case "capabilities":
        return (
          <div className="space-y-2">
            {CAPABILITIES.map(({ key, label, description }) => (
              <div
                key={key}
                className="flex items-center justify-between gap-4 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white">{label}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                    {description}
                  </p>
                </div>
                <Switch
                  id={`cap-${key}`}
                  checked={form.capabilities[key]}
                  onCheckedChange={(checked) =>
                    update({
                      capabilities: { ...form.capabilities, [key]: checked },
                    })
                  }
                />
              </div>
            ))}
          </div>
        );
      case "profile":
        return (
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
            <div className="relative">
              <div className="flex size-28 items-center justify-center overflow-hidden rounded-2xl border border-white/12 bg-white/[0.04]">
                {profilePreview || form.profileImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profilePreview ?? form.profileImageUrl}
                    alt="Agent avatar preview"
                    className="size-full object-cover"
                  />
                ) : (
                  <ImagePlus className="size-8 text-zinc-600" />
                )}
              </div>
            </div>
            <div className="flex-1 space-y-3 text-center sm:text-left">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadProfile(file);
                }}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="h-10 border-white/12 bg-white/[0.04] text-sm text-zinc-200 hover:bg-white/[0.08]"
              >
                {uploading ? "Uploading…" : "Select image file"}
              </Button>
              <p className="text-xs leading-relaxed text-zinc-500">
                Square images work best. You can skip this step and add an avatar
                later.
              </p>
              {form.profileImageUrl && (
                <button
                  type="button"
                  onClick={() => {
                    update({ profileImageUrl: "" });
                    setProfilePreview(null);
                  }}
                  className="text-xs text-zinc-500 underline-offset-2 hover:text-zinc-300 hover:underline"
                >
                  Remove image
                </button>
              )}
            </div>
          </div>
        );
      case "telegram":
        return (
          <div className="space-y-3">
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-sm text-zinc-500">
                @
              </span>
              <input
                className={cn(inputClass, "pl-9 font-mono")}
                placeholder="username"
                value={form.telegramUsername.replace(/^@/, "")}
                onChange={(e) =>
                  update({
                    telegramUsername: normalizeTelegramUsername(e.target.value),
                  })
                }
                autoFocus
              />
            </div>
            <p className="text-xs leading-relaxed text-zinc-500">
              Optional — link in Settings to chat with your agent and get status
              updates. Leave blank to deploy without Telegram.
            </p>
          </div>
        );
      case "nextOfKin":
        return (
          <div className="space-y-4">
            <input
              className={cn(inputClass, "font-mono text-sm")}
              placeholder="Casper public key (hex) — optional"
              value={form.nextOfKinPublicKey}
              onChange={(e) => update({ nextOfKinPublicKey: e.target.value })}
              autoFocus
            />
            <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-4">
              <p className="text-xs leading-relaxed text-zinc-500">
                If your primary wallet becomes unreachable, swept agent earnings
                route here. Use a trusted cold or hardware wallet. You can set
                this later in Human settings.
              </p>
            </div>
          </div>
        );
      case "deploy":
        return (
          <div className="space-y-4 rounded-xl border border-white/10 bg-white/[0.03] p-5">
            <div className="flex items-start gap-4">
              {(profilePreview || form.profileImageUrl) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profilePreview ?? form.profileImageUrl}
                  alt=""
                  className="size-14 rounded-xl border border-white/10 object-cover"
                />
              )}
              <div>
                <p className="text-lg font-semibold text-white">{form.name}</p>
                <p className="mt-0.5 text-sm text-zinc-500">
                  {form.domain} · {form.mode} ·{" "}
                  {MODES.find((m) => m.value === form.mode)?.sleep} (~
                  {MODES.find((m) => m.value === form.mode)?.cycles}/day)
                </p>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-zinc-400">{form.mission}</p>
            <div className="flex flex-wrap gap-1.5">
              {CAPABILITIES.filter((c) => form.capabilities[c.key]).map((c) => (
                <span
                  key={c.key}
                  className="rounded-md bg-[#F6B317]/12 px-2 py-0.5 text-xs text-[#FFD970]"
                >
                  {c.label}
                </span>
              ))}
            </div>
            <p className="border-t border-white/[0.06] pt-3 text-xs text-zinc-500">
              {normalizeTelegramUsername(form.telegramUsername) ? (
                <>Telegram: {normalizeTelegramUsername(form.telegramUsername)} · </>
              ) : null}
              {form.nextOfKinPublicKey.trim() && (
                <>Next of kin: {form.nextOfKinPublicKey.slice(0, 12)}… · </>
              )}
              After deploy, fund the agent wallet with Testnet CSPR to activate
              cycles.
            </p>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-6">
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#F6B317]/25 bg-[#0a0a0c] shadow-[0_0_100px_rgba(246,179,23,0.1)]">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-white/[0.06] px-5 py-4 sm:px-6">
          <div className="flex items-start gap-4">
            <Logo size="sm" className="mt-0.5 hidden sm:block" />
            <div>
              <h2 className="font-heading text-xl font-bold text-white sm:text-2xl">
                Deploy agent
              </h2>
              <p className="mt-1 text-sm text-zinc-500">
                Step {step + 1} of {WIZARD_STEPS.length}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-zinc-500 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Step sidebar */}
          <aside className="hidden shrink-0 border-r border-white/[0.06] bg-black/20 md:block md:w-56 lg:w-64">
            <nav className="space-y-0.5 p-3">
              {WIZARD_STEPS.map((s, i) => {
                const done = i < step;
                const active = i === step;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => i < step && setStep(i)}
                    disabled={i > step}
                    className={cn(
                      "w-full rounded-lg px-3 py-2.5 text-left transition-colors",
                      active && "bg-[#F6B317]/12",
                      done && "cursor-pointer hover:bg-white/[0.04]",
                      i > step && "opacity-40",
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                          done
                            ? "bg-[#F6B317] text-black"
                            : active
                              ? "bg-[#F6B317]/25 text-[#FFD970] ring-1 ring-[#F6B317]/40"
                              : "bg-white/10 text-zinc-500",
                        )}
                      >
                        {done ? <Check className="size-3" /> : i + 1}
                      </span>
                      <span
                        className={cn(
                          "text-xs font-medium",
                          active ? "text-[#FFD970]" : "text-zinc-400",
                        )}
                      >
                        {s.title}
                      </span>
                    </div>
                    {active && (
                      <p className="mt-1.5 pl-7 text-[11px] leading-relaxed text-zinc-500">
                        {s.description}
                      </p>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Main content */}
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
              {/* Mobile step indicator */}
              <div className="mb-4 flex gap-1 md:hidden">
                {WIZARD_STEPS.map((_, i) => (
                  <div
                    key={i}
                    className={cn(
                      "h-1 flex-1 rounded-full",
                      i <= step
                        ? "bg-gradient-to-r from-[#FFD970] to-[#F6B317]"
                        : "bg-white/10",
                    )}
                  />
                ))}
              </div>

              <div className="md:hidden">
                <h3 className="font-heading text-lg font-semibold text-white">
                  {currentStep.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-500">
                  {currentStep.description}
                </p>
              </div>

              <div className="hidden md:block">
                <h3 className="font-heading text-xl font-semibold text-white">
                  {currentStep.title}
                </h3>
                <p className="mt-2 max-w-lg text-sm leading-relaxed text-zinc-500">
                  {currentStep.description}
                </p>
              </div>

              <div className="mt-6">{renderStepContent()}</div>

              {error && (
                <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
                  {error}
                </p>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-5 py-4 sm:px-6">
              <Button
                type="button"
                variant="outline"
                onClick={back}
                disabled={step === 0 || loading}
                className="h-10 gap-1 border-white/12 px-4 text-sm"
              >
                <ChevronLeft className="size-4" />
                Back
              </Button>

              {step < WIZARD_STEPS.length - 1 ? (
                <Button
                  type="button"
                  onClick={next}
                  disabled={!canContinue() || loading || uploading}
                  className="h-10 gap-1 bg-gradient-to-r from-[#FFD970] to-[#F6B317] px-6 text-sm font-semibold text-[#050505] hover:brightness-110"
                >
                  Continue
                  <ChevronRight className="size-4" />
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={deploy}
                  disabled={loading}
                  className="h-10 gap-2 bg-gradient-to-r from-[#FFD970] to-[#F6B317] px-6 text-sm font-semibold text-[#050505] hover:brightness-110"
                >
                  <Rocket className="size-4" />
                  {loading ? "Deploying…" : "Deploy on Casper"}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
