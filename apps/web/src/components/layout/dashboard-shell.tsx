"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bot,
  Cpu,
  LayoutDashboard,
  LogOut,
  Map,
  Settings,
  Store,
  Users,
} from "lucide-react";
import { AgentProvider, useAgentContext } from "@/components/agents/agent-context";
import type { AgentSummary } from "@/components/agents/agent-context";
import { AgentSwitcherMenu } from "@/components/layout/agent-switcher-menu";
import { WalletMenu } from "@/components/layout/wallet-menu";
import { Logo } from "@/components/brand/logo";
import { useDisconnectWallet } from "@/components/auth/use-disconnect-wallet";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/marketplace", label: "Marketplace", icon: Store },
  { href: "/workforce", label: "Human Workforce", icon: Users },
  { href: "/models", label: "Models", icon: Cpu },
  { href: "/settings", label: "Settings", icon: Settings },
];

interface DashboardShellProps {
  publicKey: string;
  creator: {
    id: string;
    telegramUsername: string | null;
    telegramLinked: boolean;
    nextOfKinPublicKey: string | null;
    agents: AgentSummary[];
  };
  children: React.ReactNode;
}

function ShellChrome({
  publicKey,
  children,
}: {
  publicKey: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const disconnect = useDisconnectWallet();
  const { agents, requestDashboardTour } = useAgentContext();
  const hasAgents = agents.length > 0;

  const handleTakeTour = () => {
    if (!hasAgents) return;
    requestDashboardTour();
    if (pathname !== "/dashboard") {
      router.push("/dashboard");
    }
  };

  return (
    <div className="flex min-h-screen bg-[#050505]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[268px] flex-col border-r border-white/[0.06] bg-[#080809] lg:flex">
        <div className="flex h-16 items-center border-b border-white/[0.06] px-5">
          <Logo href="/dashboard" size="md" className="max-w-[228px]" />
        </div>

        <nav className="flex-1 space-y-1 p-3" data-tour="sidebar-nav">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-[#F6B317]/12 text-[#FFD970] ring-1 ring-[#F6B317]/25"
                    : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200",
                )}
              >
                <Icon className={cn("size-4", active && "text-[#FFD970]")} />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-white/[0.06] p-4">
          <div className="flex items-center gap-3 rounded-lg bg-white/[0.03] px-3 py-2.5">
            <Bot className="size-4 text-[#65D8FF]" />
            <div>
              <p className="text-xs font-medium text-zinc-300">Agent OS</p>
              <p className="text-[11px] text-zinc-500">Casper Testnet</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleTakeTour}
            disabled={!hasAgents}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-400 transition-colors hover:bg-[#F6B317]/10 hover:text-[#FFD970] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Map className="size-4" />
            Take tour
          </button>
          <button
            type="button"
            onClick={disconnect}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-300"
          >
            <LogOut className="size-4" />
            Log out
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen flex-1 flex-col lg:pl-[268px]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/[0.06] bg-[#050505]/90 px-4 backdrop-blur-xl md:px-8">
          <div className="flex items-center lg:hidden">
            <Logo href="/dashboard" size="md" />
          </div>
          <div className="hidden flex-1 lg:block" />
          <div className="flex items-center gap-2">
            <WalletMenu publicKey={publicKey} />
            <AgentSwitcherMenu />
          </div>
        </header>

        <nav className="flex gap-1 overflow-x-auto border-b border-white/[0.06] bg-[#080809] px-3 py-2 lg:hidden" data-tour="sidebar-nav">
          {navItems.map(({ href, label }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "shrink-0 rounded-md px-3 py-1.5 text-xs font-medium",
                  active
                    ? "bg-[#F6B317]/15 text-[#FFD970]"
                    : "text-zinc-500",
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        <main className="flex-1 px-4 py-8 md:px-8 md:py-10">{children}</main>
      </div>
    </div>
  );
}

export function DashboardShell({
  publicKey,
  creator,
  children,
}: DashboardShellProps) {
  return (
    <AgentProvider creator={creator}>
      <ShellChrome publicKey={publicKey}>{children}</ShellChrome>
    </AgentProvider>
  );
}
