"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Copy, LogOut, Wallet } from "lucide-react";
import { useClickRef } from "@/components/providers/click-provider";
import { useDisconnectWallet } from "@/components/auth/use-disconnect-wallet";
import { cn } from "@/lib/utils";

function truncateKey(key: string) {
  if (key.length <= 16) return key;
  return `${key.slice(0, 8)}…${key.slice(-6)}`;
}

export function WalletMenu({ publicKey }: { publicKey: string }) {
  const { provider } = useClickRef();
  const disconnect = useDisconnectWallet();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const copyKey = useCallback(async () => {
    await navigator.clipboard.writeText(publicKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [publicKey]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex h-10 items-center gap-2.5 rounded-lg border border-white/10 bg-white/[0.04] pl-3 pr-2.5",
          "text-sm transition-colors hover:border-[#F6B317]/30 hover:bg-white/[0.07]",
          open && "border-[#F6B317]/40 bg-white/[0.07]",
        )}
      >
        <span className="flex size-7 items-center justify-center rounded-md bg-[#F6B317]/15">
          <Wallet className="size-3.5 text-[#FFD970]" />
        </span>
        <span className="font-mono text-xs text-zinc-200 md:text-sm">
          {truncateKey(publicKey)}
        </span>
        <ChevronDown
          className={cn("size-4 text-zinc-500 transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <div className="absolute top-[calc(100%+8px)] right-0 z-50 w-72 overflow-hidden rounded-xl border border-white/10 bg-[#0c0c0e] shadow-2xl shadow-black/60">
          <div className="border-b border-white/[0.06] px-4 py-3">
            <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase">
              Connected wallet
            </p>
            <p className="mt-1.5 font-mono text-xs leading-relaxed break-all text-zinc-200">
              {publicKey}
            </p>
            {provider && (
              <p className="mt-1 text-xs text-zinc-500 capitalize">{provider}</p>
            )}
          </div>
          <div className="p-1.5">
            <button
              type="button"
              onClick={copyKey}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-zinc-300 hover:bg-white/[0.06]"
            >
              <Copy className="size-4 text-zinc-500" />
              {copied ? "Copied" : "Copy public key"}
            </button>
            <button
              type="button"
              onClick={disconnect}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-red-300 hover:bg-red-500/10"
            >
              <LogOut className="size-4" />
              Disconnect wallet
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
