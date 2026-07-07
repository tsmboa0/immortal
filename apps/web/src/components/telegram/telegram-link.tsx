"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function TelegramLink({
  creatorId,
  onLinked,
}: {
  creatorId: string;
  onLinked: () => void;
}) {
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    fetch("/api/telegram/link-token", { method: "POST" })
      .then((r) => r.json())
      .then((d) => setLinkUrl(d.linkUrl))
      .catch(console.error);
  }, []);

  const checkStatus = async () => {
    setChecking(true);
    const res = await fetch("/api/auth/session");
    const data = await res.json();
    if (data.creator?.telegramLinked) onLinked();
    setChecking(false);
  };

  return (
    <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-5">
      <div className="flex items-start gap-3">
        <MessageCircle className="mt-0.5 size-5 text-amber-400" />
        <div className="flex-1">
          <h3 className="font-medium text-amber-100">Operator chat via Telegram</h3>
          <p className="mt-1 text-sm text-zinc-400">
            Link Telegram to chat with your agent here (same operator tools as
            the dashboard), request extra tasks, and receive cycle summaries.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {linkUrl && (
              <a
                href={linkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  buttonVariants(),
                  "bg-amber-400 text-black hover:bg-amber-300",
                )}
              >
                Link Telegram
              </a>
            )}
            <Button
              variant="outline"
              onClick={checkStatus}
              disabled={checking}
              className="border-white/10"
            >
              {checking ? "Checking…" : "I linked it"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
