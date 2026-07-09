import { getCreatorSession } from "@/lib/session";
import { SettingsClient } from "@/components/settings/settings-client";
import { parseAgentCapabilities } from "@/lib/agent-capabilities";
import type { ComponentProps } from "react";

type SettingsCreator = ComponentProps<typeof SettingsClient>["creator"];

export default async function SettingsPage() {
  const creator = await getCreatorSession();
  if (!creator) return null;

  const creatorForClient: SettingsCreator = {
    id: creator.id,
    publicKey: creator.publicKey,
    email: creator.email,
    nextOfKinPublicKey: creator.nextOfKinPublicKey,
    telegramUsername: creator.telegramUsername,
    telegramChatId: creator.telegramChatId,
    agents: creator.agents.map((agent) => ({
      id: agent.id,
      name: agent.name,
      mission: agent.mission,
      domain: agent.domain,
      mode: agent.mode,
      status: agent.status,
      cyclesPerDay: agent.cyclesPerDay,
      profileImageUrl: agent.profileImageUrl,
      guardrails: agent.guardrails,
      capabilities: parseAgentCapabilities(agent.capabilities),
      sweepFrequencyDays: agent.sweepFrequencyDays,
      creditTopUpPercent: agent.creditTopUpPercent,
      creditAutoTopUpEnabled: agent.creditAutoTopUpEnabled,
      operatingReserveMotes: agent.operatingReserveMotes.toString(),
      spendCapPerAction: agent.spendCapPerAction.toString(),
    })),
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-heading text-2xl font-bold text-white md:text-3xl">
          Settings
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Configure your agents and creator profile in one place.
        </p>
      </div>
      <SettingsClient creator={creatorForClient} />
    </div>
  );
}
