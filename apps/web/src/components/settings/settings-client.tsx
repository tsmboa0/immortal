"use client";

import { useCallback, useRef, useState } from "react";
import {
  Bot,
  ImagePlus,
  Mail,
  Shield,
  Trash2,
  User,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { TelegramLink } from "@/components/telegram/telegram-link";
import {
  Field,
  SectionCard,
  Tabs,
  compactControlClass,
  inputClass,
  selectClass,
} from "@/components/ui/platform-form";
import { cn } from "@/lib/utils";

const MODES = [
  { value: "CONSERVATIVE", label: "Conservative", cycles: 6 },
  { value: "MODERATE", label: "Moderate", cycles: 12 },
  { value: "AGGRESSIVE", label: "Aggressive", cycles: 24 },
];

const CSPR_MOTES_PER_CSPR = 1_000_000_000;
const DEFAULT_OPERATING_RESERVE_CSPR = 500;
const DEFAULT_SPEND_CAP_PER_ACTION_CSPR = 1000;

function motesStringToCspr(motes: string | undefined, fallback: number): number {
  if (!motes) return fallback;
  const n = Number(motes);
  return Number.isFinite(n) ? n / CSPR_MOTES_PER_CSPR : fallback;
}

import {
  MODULE_CAPABILITIES,
  SKILL_CAPABILITIES,
  isCapabilityEnabled,
} from "@/lib/agent-capabilities";

interface Agent {
  id: string;
  name: string;
  mission: string;
  domain: string;
  mode: string;
  status: string;
  cyclesPerDay: number;
  profileImageUrl: string | null;
  guardrails: string | null;
  capabilities: Record<string, boolean>;
  sweepFrequencyDays: number | null;
  creditTopUpPercent: number;
  creditAutoTopUpEnabled: boolean;
  operatingReserveMotes: string;
  spendCapPerAction: string;
}

type AgentDraft = Partial<Agent> & {
  operatingReserveCspr?: number;
  spendCapPerActionCspr?: number;
};

interface Creator {
  id: string;
  publicKey: string;
  email: string | null;
  nextOfKinPublicKey: string | null;
  telegramUsername: string | null;
  telegramChatId: string | null;
  agents: Agent[];
}

function truncateKey(key: string) {
  if (key.length <= 20) return key;
  return `${key.slice(0, 10)}…${key.slice(-8)}`;
}

function CapabilityToggleTile({
  label,
  description,
  detail,
  checked,
  onCheckedChange,
}: {
  label: string;
  description: string;
  detail?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-white">{label}</p>
        <p className="truncate text-[11px] text-zinc-500">{description}</p>
        {detail && (
          <p className="truncate font-mono text-[10px] text-zinc-600">{detail}</p>
        )}
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

function normalizeTelegram(raw: string) {
  const t = raw.trim();
  if (!t) return "";
  return t.startsWith("@") ? t : `@${t}`;
}

export function SettingsClient({ creator: initial }: { creator: Creator }) {
  const [tab, setTab] = useState<"agent" | "human">("agent");
  const [creator, setCreator] = useState(initial);
  const [selectedId, setSelectedId] = useState(initial.agents[0]?.id ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Human fields
  const [email, setEmail] = useState(initial.email ?? "");
  const [telegramUsername, setTelegramUsername] = useState(
    initial.telegramUsername ?? "",
  );
  const [nextOfKin, setNextOfKin] = useState(initial.nextOfKinPublicKey ?? "");

  // Agent draft
  const agent = creator.agents.find((a) => a.id === selectedId);
  const [agentDraft, setAgentDraft] = useState<AgentDraft>({});

  const draft = { ...agent, ...agentDraft } as Agent | undefined;

  const operatingReserveCspr =
    agentDraft.operatingReserveCspr ??
    motesStringToCspr(agent?.operatingReserveMotes, DEFAULT_OPERATING_RESERVE_CSPR);

  const spendCapPerActionCspr =
    agentDraft.spendCapPerActionCspr ??
    motesStringToCspr(
      agent?.spendCapPerAction,
      DEFAULT_SPEND_CAP_PER_ACTION_CSPR,
    );

  const patchAgent = (patch: AgentDraft) =>
    setAgentDraft((d) => ({ ...d, ...patch }));

  const flashSaved = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const saveHuman = async () => {
    setSaving(true);
    const res = await fetch("/api/settings/creator", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email || null,
        telegramUsername: telegramUsername || null,
        nextOfKinPublicKey: nextOfKin || null,
      }),
    });
    setSaving(false);
    if (res.ok) flashSaved();
  };

  const saveAgent = async () => {
    if (!draft?.id) return;
    setSaving(true);
    const res = await fetch(`/api/agents/${draft.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: draft.name,
        mission: draft.mission,
        profileImageUrl: draft.profileImageUrl,
        guardrails: draft.guardrails,
        mode: draft.mode,
        capabilities: draft.capabilities,
        sweepFrequencyDays: draft.sweepFrequencyDays,
        creditTopUpPercent: draft.creditTopUpPercent,
        creditAutoTopUpEnabled: draft.creditAutoTopUpEnabled,
        operatingReserveCspr,
        spendCapPerActionCspr,
      }),
    });
    setSaving(false);
    if (res.ok) {
      const { agent: updated } = await res.json();
      setCreator((c) => ({
        ...c,
        agents: c.agents.map((a) => (a.id === updated.id ? { ...a, ...updated, capabilities: updated.capabilities as Record<string, boolean> } : a)),
      }));
      setAgentDraft({});
      flashSaved();
    }
  };

  const uploadAvatar = async (file: File) => {
    if (!draft) return;
    setUploading(true);
    const body = new FormData();
    body.append("file", file);
    const res = await fetch("/api/upload/agent-avatar", { method: "POST", body });
    const data = await res.json();
    setUploading(false);
    if (res.ok) patchAgent({ profileImageUrl: data.url });
  };

  const onSelectAgent = (id: string) => {
    setSelectedId(id);
    setAgentDraft({});
    setDeleteConfirm("");
    setDeleteError(null);
  };

  const deleteAgent = async () => {
    if (!draft?.id || deleteConfirm !== draft.name) return;
    setDeleting(true);
    setDeleteError(null);
    const res = await fetch(`/api/agents/${draft.id}`, { method: "DELETE" });
    const data = await res.json();
    setDeleting(false);
    if (!res.ok) {
      setDeleteError(data.error ?? "Failed to delete agent");
      return;
    }
    setCreator((c) => {
      const remaining = c.agents.filter((a) => a.id !== draft.id);
      setSelectedId(remaining[0]?.id ?? "");
      if (remaining.length === 0) {
        window.location.href = "/dashboard";
      }
      return { ...c, agents: remaining };
    });
    setDeleteConfirm("");
  };

  const sweepMode =
    draft?.sweepFrequencyDays == null ? "never" : "scheduled";

  return (
    <div className="space-y-6">
      <Tabs
        tabs={[
          { id: "agent", label: "Agent settings", icon: <Bot className="size-4" /> },
          { id: "human", label: "Human settings", icon: <User className="size-4" /> },
        ]}
        active={tab}
        onChange={(id) => setTab(id as "agent" | "human")}
      />

      {tab === "human" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <SectionCard
            accent="cyan"
            title="Identity & contact"
            description="Contact info and optional Telegram for operator chat."
          >
            <div className="space-y-5">
              <Field label="Email" description="Account notifications and recovery.">
                <div className="relative">
                  <Mail className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-600" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className={cn(inputClass, "pl-10")}
                  />
                </div>
              </Field>

              <Field
                label="Telegram username"
                description="Optional @handle for cycle summaries and operator chat via Telegram."
              >
                <div className="relative">
                  <span className="absolute top-1/2 left-3 font-mono text-sm text-zinc-600">
                    @
                  </span>
                  <input
                    value={telegramUsername.replace(/^@/, "")}
                    onChange={(e) =>
                      setTelegramUsername(normalizeTelegram(e.target.value))
                    }
                    placeholder="username"
                    className={cn(inputClass, "pl-9 font-mono")}
                  />
                </div>
              </Field>

              {!creator.telegramChatId && (
                <div className="rounded-lg border border-[#65D8FF]/20 bg-[#65D8FF]/5 p-4">
                  <p className="text-xs font-medium text-[#65D8FF]">
                    Link the bot to chat with your agent on Telegram
                  </p>
                  <div className="mt-3">
                    <TelegramLink
                      creatorId={creator.id}
                      onLinked={() => window.location.reload()}
                    />
                  </div>
                </div>
              )}
              {creator.telegramChatId && (
                <p className="text-xs text-emerald-400/90">
                  Telegram bot connected ✓
                </p>
              )}
            </div>
          </SectionCard>

          <SectionCard
            accent="gold"
            title="Wallets"
            description="Your connected Casper wallet and earnings fallback."
          >
            <div className="space-y-5">
              <Field
                label="Creator wallet"
                description="Connected via CSPR.click. Used to sign deployments."
              >
                <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-black/30 px-4 py-3">
                  <Wallet className="size-4 shrink-0 text-[#FFD970]" />
                  <p className="font-mono text-xs break-all text-zinc-300">
                    {creator.publicKey}
                  </p>
                </div>
              </Field>

              <Field
                label="Next of kin wallet"
                description="Receives swept earnings if your primary wallet is unreachable."
              >
                <input
                  value={nextOfKin}
                  onChange={(e) => setNextOfKin(e.target.value)}
                  placeholder="Casper public key (hex)"
                  className={cn(inputClass, "font-mono text-xs")}
                />
              </Field>
            </div>
          </SectionCard>

          <div className="lg:col-span-2">
            <Button
              onClick={saveHuman}
              disabled={saving}
              className="h-10 bg-gradient-to-r from-[#FFD970] to-[#F6B317] px-6 text-sm font-semibold text-[#050505] hover:brightness-110"
            >
              {saving ? "Saving…" : saved ? "Saved ✓" : "Save human settings"}
            </Button>
          </div>
        </div>
      )}

      {tab === "agent" && (
        <>
          {creator.agents.length === 0 ? (
            <SectionCard accent="gold" title="No agents deployed">
              <p className="text-sm text-zinc-500">
                Deploy an agent from the dashboard to configure profile, guardrails,
                capabilities, and operating mode.
              </p>
            </SectionCard>
          ) : (
            <>
              <div className="max-w-4xl space-y-6">
                {creator.agents.length > 1 && (
                  <Field
                    label="Agent"
                    description="Choose which agent to configure."
                    layout="inline"
                    controlClassName="sm:max-w-[16rem]"
                  >
                    <select
                      value={selectedId}
                      onChange={(e) => onSelectAgent(e.target.value)}
                      className={cn(selectClass, compactControlClass)}
                    >
                      {creator.agents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}

                {draft && (
                  <div className="space-y-6">
                  <SectionCard accent="gold" title="Profile" description="Public agent identity.">
                    <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                      <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black/40">
                        {draft.profileImageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={draft.profileImageUrl}
                            alt=""
                            className="size-full object-cover"
                          />
                        ) : (
                          <ImagePlus className="size-8 text-zinc-600" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-4">
                        <Field label="Agent name" className="max-w-md">
                          <input
                            value={draft.name}
                            onChange={(e) => patchAgent({ name: e.target.value })}
                            className={inputClass}
                          />
                        </Field>
                        <input
                          ref={fileRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) uploadAvatar(f);
                          }}
                        />
                        <Button
                          variant="outline"
                          onClick={() => fileRef.current?.click()}
                          disabled={uploading}
                          className="h-9 w-fit border-white/12 text-xs"
                        >
                          {uploading ? "Uploading…" : "Change profile image"}
                        </Button>
                      </div>
                    </div>
                  </SectionCard>

                  <SectionCard
                    accent="violet"
                    title="Mission & guardrails"
                    description="What the agent optimizes for and hard limits on behavior."
                  >
                    <div className="max-w-2xl space-y-5">
                      <Field label="Mission">
                        <textarea
                          value={draft.mission}
                          onChange={(e) => patchAgent({ mission: e.target.value })}
                          rows={3}
                          className={cn(inputClass, "resize-none leading-relaxed")}
                        />
                      </Field>
                      <Field
                        label="Guardrails"
                        description="Additional rules: spend limits, forbidden actions, tone, compliance."
                      >
                        <div className="relative">
                          <Shield className="absolute top-3 left-3 size-4 text-zinc-600" />
                          <textarea
                            value={draft.guardrails ?? ""}
                            onChange={(e) =>
                              patchAgent({ guardrails: e.target.value })
                            }
                            placeholder="Never spend more than 2 CSPR per action. Do not interact with unverified contracts."
                            rows={4}
                            className={cn(inputClass, "resize-none pl-10 leading-relaxed")}
                          />
                        </div>
                      </Field>
                    </div>
                  </SectionCard>

                  <div className="grid gap-6 md:grid-cols-2">
                    <SectionCard
                      accent="emerald"
                      title="Operating mode"
                      description="Cycle frequency and default spend aggression."
                    >
                      <select
                        value={draft.mode}
                        onChange={(e) => patchAgent({ mode: e.target.value })}
                        className={cn(selectClass, compactControlClass, "sm:min-w-full")}
                      >
                        {MODES.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label} — {m.cycles}/day
                          </option>
                        ))}
                      </select>
                    </SectionCard>

                    <SectionCard
                      accent="gold"
                      title="Treasury & withdrawals"
                      description="Manual withdraw from dashboard, or optional auto-sweep."
                    >
                      <div className="space-y-4">
                        <Field
                          label="Auto-sweep"
                          description="Send excess above reserve to your wallet."
                          layout="inline"
                          controlClassName="sm:max-w-[11rem]"
                        >
                          <select
                            value={sweepMode}
                            onChange={(e) => {
                              if (e.target.value === "never") {
                                patchAgent({ sweepFrequencyDays: null });
                              } else {
                                patchAgent({
                                  sweepFrequencyDays:
                                    draft.sweepFrequencyDays && draft.sweepFrequencyDays >= 1
                                      ? draft.sweepFrequencyDays
                                      : 7,
                                });
                              }
                            }}
                            className={cn(selectClass, compactControlClass)}
                          >
                            <option value="never">Never</option>
                            <option value="scheduled">Scheduled</option>
                          </select>
                        </Field>

                        {sweepMode === "scheduled" && (
                          <Field
                            label="Every (days)"
                            description="Min 1 day. Reserve stays for gas."
                            layout="inline"
                            controlClassName="sm:max-w-[5.5rem]"
                          >
                            <input
                              type="number"
                              min={1}
                              max={365}
                              value={draft.sweepFrequencyDays ?? 7}
                              onChange={(e) => {
                                const n = Number.parseInt(e.target.value, 10);
                                patchAgent({
                                  sweepFrequencyDays:
                                    Number.isFinite(n) && n >= 1 ? n : 1,
                                });
                              }}
                              className={cn(inputClass, compactControlClass, "font-mono")}
                            />
                          </Field>
                        )}
                      </div>
                    </SectionCard>
                  </div>

                  <SectionCard
                    accent="gold"
                    title="Wallet limits"
                    description="Minimum balance kept on-chain and max spend per action."
                    className="max-w-lg"
                  >
                    <div className="space-y-4">
                      <Field
                        label="Operating reserve (CSPR)"
                        description="Minimum balance kept for gas and trading. Withdraw Max leaves this amount."
                        layout="inline"
                        controlClassName="sm:max-w-[7rem]"
                      >
                        <input
                          type="number"
                          min={1}
                          max={10000}
                          step={1}
                          value={operatingReserveCspr}
                          onChange={(e) => {
                            const n = Number.parseFloat(e.target.value);
                            patchAgent({
                              operatingReserveCspr:
                                Number.isFinite(n) && n >= 1 ? n : 1,
                            });
                          }}
                          className={cn(inputClass, compactControlClass, "font-mono")}
                        />
                      </Field>
                      <Field
                        label="Spend cap per action (CSPR)"
                        description="Maximum CSPR for a single swap, purchase, or on-chain action."
                        layout="inline"
                        controlClassName="sm:max-w-[7rem]"
                      >
                        <input
                          type="number"
                          min={1}
                          max={10000}
                          step={1}
                          value={spendCapPerActionCspr}
                          onChange={(e) => {
                            const n = Number.parseFloat(e.target.value);
                            patchAgent({
                              spendCapPerActionCspr:
                                Number.isFinite(n) && n >= 1 ? n : 1,
                            });
                          }}
                          className={cn(inputClass, compactControlClass, "font-mono")}
                        />
                      </Field>
                    </div>
                  </SectionCard>

                  <SectionCard
                    accent="cyan"
                    title="AI fuel & credit top-up"
                    description="Treasury slice → compute credits, daily and when low."
                    className="max-w-lg"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">
                            Auto top-up
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            Excess → AI fuel
                          </p>
                        </div>
                        <Switch
                          checked={draft.creditAutoTopUpEnabled !== false}
                          onCheckedChange={(checked) =>
                            patchAgent({ creditAutoTopUpEnabled: checked })
                          }
                        />
                      </div>

                      {draft.creditAutoTopUpEnabled !== false && (
                        <Field
                          label="Excess → credits"
                          description="Once per UTC day and when credits are low."
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              value={draft.creditTopUpPercent ?? 10}
                              onChange={(e) =>
                                patchAgent({
                                  creditTopUpPercent: Number(e.target.value),
                                })
                              }
                              className="min-w-0 flex-1 accent-[#65D8FF]"
                            />
                            <span className="w-10 shrink-0 text-right font-mono text-sm text-[#65D8FF]">
                              {draft.creditTopUpPercent ?? 10}%
                            </span>
                          </div>
                        </Field>
                      )}
                    </div>
                  </SectionCard>

                  </div>
                )}
              </div>

              {draft && (
                <div className="space-y-6">
                  <SectionCard
                    accent="cyan"
                    title="Capabilities & skills"
                    description="Modules and bundled skill docs the agent can use during cycles."
                  >
                    <div className="space-y-5">
                      <div>
                        <p className="mb-2 text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                          Modules
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {MODULE_CAPABILITIES.map(({ key, label, description }) => (
                            <div
                              key={key}
                              className="w-full min-w-[220px] flex-1 sm:max-w-[calc(50%-0.25rem)] lg:max-w-[calc(25%-0.375rem)]"
                            >
                              <CapabilityToggleTile
                                label={label}
                                description={description}
                                checked={isCapabilityEnabled(
                                  draft.capabilities as Record<string, boolean>,
                                  key,
                                )}
                                onCheckedChange={(checked) =>
                                  patchAgent({
                                    capabilities: {
                                      ...(draft.capabilities as Record<string, boolean>),
                                      [key]: checked,
                                    },
                                  })
                                }
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="mb-2 text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                          Bundled skills
                        </p>
                        <p className="mb-2 text-[11px] text-zinc-600">
                          Markdown playbooks copied to the agent. New skills default off.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {SKILL_CAPABILITIES.map(({ key, label, description, skillFile }) => (
                            <div
                              key={key}
                              className="w-full min-w-[220px] flex-1 sm:max-w-[calc(50%-0.25rem)] lg:max-w-[calc(33.333%-0.375rem)] xl:max-w-[calc(25%-0.375rem)]"
                            >
                              <CapabilityToggleTile
                                label={label}
                                description={description}
                                detail={skillFile}
                                checked={isCapabilityEnabled(
                                  draft.capabilities as Record<string, boolean>,
                                  key,
                                )}
                                onCheckedChange={(checked) =>
                                  patchAgent({
                                    capabilities: {
                                      ...(draft.capabilities as Record<string, boolean>),
                                      [key]: checked,
                                    },
                                  })
                                }
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </SectionCard>

                  <div className="max-w-4xl space-y-6">
                  <Button
                    onClick={saveAgent}
                    disabled={saving}
                    className="h-10 w-fit bg-gradient-to-r from-[#FFD970] to-[#F6B317] px-6 text-sm font-semibold text-[#050505] hover:brightness-110"
                  >
                    {saving ? "Saving…" : saved ? "Saved ✓" : "Save agent settings"}
                  </Button>

                  <SectionCard
                    accent="gold"
                    title="Danger zone"
                    description="Permanently remove this agent. Cannot be undone."
                    className="max-w-2xl border-red-500/20"
                  >
                    <div className="space-y-4">
                      <p className="text-sm text-zinc-400">
                        Deleting{" "}
                        <span className="font-medium text-white">{draft.name}</span>{" "}
                        removes all cycle logs, events, and jobs. Funds in the
                        agent operating wallet are{" "}
                        <span className="text-red-300">not</span> automatically
                        swept — withdraw first if needed.
                      </p>
                      <Field
                        label={`Type "${draft.name}" to confirm`}
                        className="max-w-sm"
                      >
                        <input
                          value={deleteConfirm}
                          onChange={(e) => setDeleteConfirm(e.target.value)}
                          placeholder={draft.name}
                          className={cn(
                            inputClass,
                            "border-red-500/20 focus:border-red-500/40",
                          )}
                        />
                      </Field>
                      {deleteError && (
                        <p className="text-xs text-red-400">{deleteError}</p>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        disabled={
                          deleting || deleteConfirm.trim() !== draft.name
                        }
                        onClick={deleteAgent}
                        className="h-10 w-fit gap-2 border-red-500/40 bg-red-500/10 text-red-400 hover:bg-red-500/20 hover:text-red-300"
                      >
                        <Trash2 className="size-4" />
                        {deleting ? "Deleting…" : "Delete agent permanently"}
                      </Button>
                    </div>
                  </SectionCard>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
