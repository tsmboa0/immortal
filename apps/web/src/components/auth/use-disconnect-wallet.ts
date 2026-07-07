"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useClickRef } from "@/components/providers/click-provider";

export function useDisconnectWallet() {
  const { signOut } = useClickRef();
  const router = useRouter();

  return useCallback(async () => {
    signOut();
    await fetch("/api/auth/session", { method: "DELETE" });
    router.push("/");
  }, [signOut, router]);
}
