import { getCreatorSession } from "@/lib/session";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Navbar } from "@/components/landing/navbar";

function creatorBootstrap(creator: NonNullable<Awaited<ReturnType<typeof getCreatorSession>>>) {
  return {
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
  };
}

export default async function MarketplaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const creator = await getCreatorSession();

  if (creator) {
    return (
      <DashboardShell publicKey={creator.publicKey} creator={creatorBootstrap(creator)}>
        {children}
      </DashboardShell>
    );
  }

  return (
    <div className="min-h-screen bg-[#050505]">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pb-8 pt-24 md:px-8 md:pb-10">
        {children}
      </main>
    </div>
  );
}
