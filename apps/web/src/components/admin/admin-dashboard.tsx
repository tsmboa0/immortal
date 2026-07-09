import { getCasperExplorerTxUrl } from "@/lib/casper-explorer";

interface AdminEvent {
  id: string;
  type: string;
  summary: string;
  txHash: string | null;
  createdAt: string;
}

interface AdminAgent {
  id: string;
  name: string;
  domain: string;
  status: string;
  registryTxHash: string | null;
  createdAt: string;
  events: AdminEvent[];
}

interface AdminCreator {
  id: string;
  publicKey: string;
  email: string | null;
  telegramUsername: string | null;
  signupIp: string | null;
  signupLocation: string | null;
  lastLoginIp: string | null;
  lastLoginLocation: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  agents: AdminAgent[];
}

function truncateKey(key: string) {
  if (key.length <= 20) return key;
  return `${key.slice(0, 10)}…${key.slice(-8)}`;
}

function formatWhen(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

function MetaLine({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <p className="text-xs text-zinc-500">
      <span className="text-zinc-600">{label}:</span> {value}
    </p>
  );
}

export function AdminDashboard({ creators }: { creators: AdminCreator[] }) {
  const agentCount = creators.reduce((n, c) => n + c.agents.length, 0);
  const txCount = creators.reduce(
    (n, c) => n + c.agents.reduce((m, a) => m + a.events.length, 0),
    0,
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <header className="border-b border-white/10 pb-6">
        <p className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
          Internal
        </p>
        <h1 className="font-heading mt-1 text-2xl font-bold text-white">
          Admin
        </h1>
        <p className="mt-2 text-sm text-zinc-500">
          {creators.length} users · {agentCount} agents · {txCount} on-chain
          events
        </p>
      </header>

      <div className="mt-8 space-y-6">
        {creators.length === 0 ? (
          <p className="text-sm text-zinc-500">No users yet.</p>
        ) : (
          creators.map((creator) => (
            <section
              key={creator.id}
              className="rounded-xl border border-white/10 bg-white/[0.02]"
            >
              <div className="border-b border-white/[0.06] px-4 py-4 sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p
                      className="font-mono text-sm text-zinc-200"
                      title={creator.publicKey}
                    >
                      {truncateKey(creator.publicKey)}
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
                      Joined {formatWhen(creator.createdAt)}
                      {creator.email ? ` · ${creator.email}` : ""}
                      {creator.telegramUsername
                        ? ` · ${creator.telegramUsername}`
                        : ""}
                    </p>
                  </div>
                  <span className="rounded-full border border-white/10 px-2.5 py-0.5 text-[11px] text-zinc-400">
                    {creator.agents.length} agent
                    {creator.agents.length === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="mt-3 space-y-0.5">
                  <MetaLine label="Signup IP" value={creator.signupIp} />
                  <MetaLine label="Signup location" value={creator.signupLocation} />
                  <MetaLine label="Last login IP" value={creator.lastLoginIp} />
                  <MetaLine
                    label="Last login location"
                    value={creator.lastLoginLocation}
                  />
                  {creator.lastLoginAt && (
                    <p className="text-xs text-zinc-500">
                      <span className="text-zinc-600">Last seen:</span>{" "}
                      {formatWhen(creator.lastLoginAt)}
                    </p>
                  )}
                </div>
              </div>

              {creator.agents.length === 0 ? (
                <p className="px-4 py-4 text-sm text-zinc-600 sm:px-5">
                  No agents deployed.
                </p>
              ) : (
                creator.agents.map((agent) => (
                  <div
                    key={agent.id}
                    className="border-t border-white/[0.06] px-4 py-4 sm:px-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-white">
                          {agent.name}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {agent.domain} · {agent.status} ·{" "}
                          {formatWhen(agent.createdAt)}
                        </p>
                      </div>
                      {agent.registryTxHash && (
                        <a
                          href={getCasperExplorerTxUrl(agent.registryTxHash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-medium text-[#65D8FF] hover:underline"
                        >
                          Registry tx
                        </a>
                      )}
                    </div>

                    {agent.events.length === 0 ? (
                      <p className="mt-3 text-xs text-zinc-600">
                        No on-chain transactions recorded.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-2">
                        {agent.events.map((event) => (
                          <li
                            key={event.id}
                            className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-lg border border-white/[0.04] bg-black/20 px-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs text-zinc-300">
                                {event.summary}
                              </p>
                              <p className="mt-0.5 text-[10px] tracking-wide text-zinc-600 uppercase">
                                {event.type.replace(/_/g, " ")}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              {event.txHash && (
                                <a
                                  href={getCasperExplorerTxUrl(event.txHash)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono text-[11px] text-[#65D8FF] hover:underline"
                                >
                                  {truncateKey(event.txHash)}
                                </a>
                              )}
                              <p className="text-[10px] text-zinc-600">
                                {formatWhen(event.createdAt)}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))
              )}
            </section>
          ))
        )}
      </div>
    </div>
  );
}
