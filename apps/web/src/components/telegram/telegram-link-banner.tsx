"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function TelegramLinkBanner({
  onLinked,
}: {
  onLinked?: () => void;
}) {
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    fetch("/api/telegram/link-token", { method: "POST" })
      .then((r) => r.json())
      .then((d) => setLinkUrl(d.linkUrl ?? null))
      .catch(console.error);
  }, []);

  const checkLinked = async () => {
    setChecking(true);
    try {
      const res = await fetch("/api/auth/session");
      const data = await res.json();
      if (data.creator?.telegramLinked || data.creator?.telegramChatId) {
        onLinked?.();
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      data-tour="telegram-banner"
      className="relative flex flex-col gap-3 rounded-xl border border-[#65D8FF]/20 bg-gradient-to-r from-[#65D8FF]/[0.08] via-[#0c0c0e] to-[#65D8FF]/[0.04] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:py-3.5"
    >
      <div className="flex min-w-0 items-start gap-3 sm:items-center">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#65D8FF]/15 text-[#65D8FF]">
          <MessageCircle className="size-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white">
            Chat with your agent on Telegram
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
            Link Telegram to talk to your worker, assign tasks, and receive cycle
            summaries — without opening the dashboard.
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 pl-12 sm:pl-0">
        {linkUrl ? (
          <a
            href={linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              buttonVariants({ size: "sm" }),
              "h-8 bg-[#65D8FF] px-3 text-xs font-semibold text-[#050505] hover:bg-[#65D8FF]/90",
            )}
          >
            Link Telegram
          </a>
        ) : (
          <span className="text-xs text-zinc-500">Preparing link…</span>
        )}
        <button
          type="button"
          onClick={checkLinked}
          disabled={checking}
          className="h-8 rounded-lg border border-white/[0.1] px-3 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.04] disabled:opacity-50"
        >
          {checking ? "Checking…" : "I linked it"}
        </button>
      </div>
    </div>
  );
}
