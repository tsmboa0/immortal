"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useClickRef } from "@/components/providers/click-provider";
import { syncCreatorSession } from "@/lib/sync-creator-session";
import { cn } from "@/lib/utils";

interface DeployAgentButtonProps {
  className?: string;
}

export function DeployAgentButton({ className }: DeployAgentButtonProps) {
  const { publicKey, isLoaded, signIn } = useClickRef();
  const router = useRouter();
  const pendingRedirect = useRef(false);
  const sessionSynced = useRef(false);

  useEffect(() => {
    if (!publicKey || sessionSynced.current) return;
    sessionSynced.current = true;
    syncCreatorSession(publicKey).catch(console.error);
  }, [publicKey]);

  useEffect(() => {
    if (!publicKey || !pendingRedirect.current) return;

    syncCreatorSession(publicKey)
      .then((ok) => {
        if (ok) {
          pendingRedirect.current = false;
          router.push("/dashboard");
        }
      })
      .catch(console.error);
  }, [publicKey, router]);

  const handleClick = async () => {
    if (publicKey) {
      await syncCreatorSession(publicKey);
      router.push("/dashboard");
      return;
    }
    pendingRedirect.current = true;
    signIn();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={!isLoaded && !publicKey}
      className={cn(
        "inline-flex h-14 min-w-[220px] items-center justify-center gap-2 rounded-xl px-10 text-lg font-bold",
        "bg-gradient-to-r from-[#FFD970] to-[#F6B317] text-[#050505]",
        "shadow-[0_0_40px_rgba(246,179,23,0.35)] transition-all hover:brightness-110",
        "disabled:cursor-wait disabled:opacity-70",
        className,
      )}
    >
      {isLoaded || publicKey ? "Deploy Agent" : "Loading…"}
      <ArrowRight className="size-5" aria-hidden />
    </button>
  );
}
