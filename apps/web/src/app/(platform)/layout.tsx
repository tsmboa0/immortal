import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { getCreatorSession } from "@/lib/session";

export default async function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const creator = await getCreatorSession();
  if (!creator) redirect("/");

  return (
    <DashboardShell
      publicKey={creator.publicKey}
      creator={{
        id: creator.id,
        telegramUsername: creator.telegramUsername,
        telegramLinked: Boolean(creator.telegramChatId),
        nextOfKinPublicKey: creator.nextOfKinPublicKey,
        agents: creator.agents.map((agent) => ({
          id: agent.id,
          name: agent.name,
          domain: agent.domain,
          mode: agent.mode,
          status: agent.status,
          mission: agent.mission,
          creditBalance: agent.creditBalance,
          operatingPublicKey: agent.operatingPublicKey,
          cyclesPerDay: agent.cyclesPerDay,
          profileImageUrl: agent.profileImageUrl,
          registryTxHash: agent.registryTxHash,
        })),
      }}
    >
      {children}
    </DashboardShell>
  );
}
