"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useClickRef } from "@/components/providers/click-provider";
import { syncCreatorSession } from "@/lib/sync-creator-session";
import { cn } from "@/lib/utils";

interface SignInButtonProps {
  redirectTo?: string;
  className?: string;
  label?: string;
}

export function SignInButton({
  redirectTo = "/dashboard",
  className,
  label = "Sign In",
}: SignInButtonProps) {
  const { publicKey, isLoaded, signIn } = useClickRef();
  const router = useRouter();
  const pendingRedirect = useRef(false);
  const sessionSynced = useRef(false);

  // Keep session cookie fresh when wallet is already connected — no redirect.
  useEffect(() => {
    if (!publicKey || sessionSynced.current) return;
    sessionSynced.current = true;
    syncCreatorSession(publicKey).catch(console.error);
  }, [publicKey]);

  // Redirect only after the user explicitly signed in from this button.
  useEffect(() => {
    if (!publicKey || !pendingRedirect.current) return;

    syncCreatorSession(publicKey)
      .then((ok) => {
        if (ok) {
          pendingRedirect.current = false;
          router.push(redirectTo);
        }
      })
      .catch(console.error);
  }, [publicKey, redirectTo, router]);

  const goToDashboard = async () => {
    if (publicKey) {
      await syncCreatorSession(publicKey);
    }
    router.push(redirectTo);
  };

  const baseStyles = cn(
    "inline-flex h-10 items-center justify-center rounded-lg px-5 text-sm font-semibold tracking-wide transition-all",
    className,
  );

  if (publicKey) {
    return (
      <button
        type="button"
        onClick={goToDashboard}
        className={cn(
          baseStyles,
          "border-2 border-[#F6B317]/50 bg-[#F6B317]/15 text-[#FFD970] hover:bg-[#F6B317]/25",
        )}
      >
        Dashboard
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        pendingRedirect.current = true;
        signIn();
      }}
      disabled={!isLoaded}
      className={cn(
        baseStyles,
        "bg-gradient-to-r from-[#FFD970] to-[#F6B317] text-[#050505] shadow-[0_0_20px_rgba(246,179,23,0.25)] hover:brightness-110 disabled:opacity-60",
      )}
    >
      {isLoaded ? label : "Loading…"}
    </button>
  );
}
