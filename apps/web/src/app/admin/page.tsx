import { prisma } from "@immortal/db";
import { AdminDashboard } from "@/components/admin/admin-dashboard";
import type { ComponentProps } from "react";

type AdminCreators = ComponentProps<typeof AdminDashboard>["creators"];

export default async function AdminPage() {
  const rows = await prisma.creator.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      agents: {
        orderBy: { createdAt: "desc" },
        include: {
          events: {
            where: { txHash: { not: null } },
            orderBy: { createdAt: "desc" },
            take: 25,
          },
        },
      },
    },
  });

  const creators: AdminCreators = rows.map((creator) => ({
    id: creator.id,
    publicKey: creator.publicKey,
    email: creator.email,
    telegramUsername: creator.telegramUsername,
    signupIp: creator.signupIp,
    signupLocation: creator.signupLocation,
    lastLoginIp: creator.lastLoginIp,
    lastLoginLocation: creator.lastLoginLocation,
    lastLoginAt: creator.lastLoginAt?.toISOString() ?? null,
    createdAt: creator.createdAt.toISOString(),
    agents: creator.agents.map((agent) => ({
      id: agent.id,
      name: agent.name,
      domain: agent.domain,
      status: agent.status,
      registryTxHash: agent.registryTxHash,
      createdAt: agent.createdAt.toISOString(),
      events: agent.events.map((event) => ({
        id: event.id,
        type: event.type,
        summary: event.summary,
        txHash: event.txHash,
        createdAt: event.createdAt.toISOString(),
      })),
    })),
  }));

  return <AdminDashboard creators={creators} />;
}
