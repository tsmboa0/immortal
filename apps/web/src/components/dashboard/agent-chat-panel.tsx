"use client";

import { useEffect, useRef, useState } from "react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Loader2, MessageSquare, Send, User, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface Message {
  id: string;
  role: "user" | "agent";
  content: string;
}

type ChatSegment =
  | { kind: "text"; value: string }
  | { kind: "link"; href: string; label: string };

/** Strip trailing punctuation often glued on from markdown, e.g. `...ee)`. */
function cleanTrailingUrlPunctuation(url: string): string {
  return url.replace(/[)\]}>"',.;:!?]+$/g, "");
}

function segmentBareUrls(text: string): ChatSegment[] {
  if (!text) return [];
  const urlPattern = /https?:\/\/[^\s]+/g;
  const segments: ChatSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = urlPattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: "text", value: text.slice(lastIndex, match.index) });
    }
    const href = cleanTrailingUrlPunctuation(match[0]);
    segments.push({ kind: "link", href, label: href });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ kind: "text", value: text.slice(lastIndex) });
  }

  return segments;
}

/** Parse markdown links `[label](url)` then bare URLs in the remainder. */
function segmentChatContent(content: string): ChatSegment[] {
  const markdownLink = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  const segments: ChatSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = markdownLink.exec(content)) !== null) {
    if (match.index > lastIndex) {
      segments.push(...segmentBareUrls(content.slice(lastIndex, match.index)));
    }
    segments.push({
      kind: "link",
      href: match[2],
      label: match[1],
    });
    lastIndex = markdownLink.lastIndex;
  }

  if (lastIndex < content.length) {
    segments.push(...segmentBareUrls(content.slice(lastIndex)));
  }

  return segments.length > 0 ? segments : [{ kind: "text", value: content }];
}

function ChatMessageContent({ content }: { content: string }) {
  const segments = segmentChatContent(content);

  return (
    <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
      {segments.map((segment, index) =>
        segment.kind === "link" ? (
          <a
            key={index}
            href={segment.href}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all text-[#65D8FF] underline underline-offset-2 hover:text-[#65D8FF]/80"
          >
            {segment.label}
          </a>
        ) : (
          <span key={index}>{segment.value}</span>
        ),
      )}
    </span>
  );
}

interface AgentChatPanelProps {
  agentId: string;
  agentName: string;
  profileImageUrl?: string | null;
  open: boolean;
  onToggle: () => void;
}

export function AgentChatPanel({
  agentId,
  agentName,
  profileImageUrl,
  open,
  onToggle,
}: AgentChatPanelProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "agent",
      content: `${agentName} here — ask about status, mission, or give a direct instruction.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages([
      {
        id: "welcome",
        role: "agent",
        content: `${agentName} here — ask about status, mission, or give a direct instruction.`,
      },
    ]);
  }, [agentId, agentName]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, loading, open]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;

    const userMsg: Message = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
    };
    setMessages((m) => [...m, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const history = messages
        .filter((m) => m.id !== "welcome")
        .slice(-4)
        .map((m) => ({
          role: m.role === "user" ? "user" : "assistant",
          content: m.content,
        }));

      const res = await fetch(`/api/agents/${agentId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((m) => [
          ...m,
          {
            id: `a-${Date.now()}`,
            role: "agent",
            content:
              typeof data.error === "string"
                ? data.error
                : "I couldn't process that request.",
          },
        ]);
        return;
      }
      setMessages((m) => [
        ...m,
        {
          id: `a-${Date.now()}`,
          role: "agent",
          content: data.reply ?? "I couldn't process that request.",
        },
      ]);
    } catch {
      setMessages((m) => [
        ...m,
        {
          id: `e-${Date.now()}`,
          role: "agent",
          content: "Connection error. Try again in a moment.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          data-tour="chat-fab"
          onClick={onToggle}
          className="fixed bottom-6 right-6 z-50 flex size-14 items-center justify-center rounded-full bg-gradient-to-r from-[#FFD970] to-[#F6B317] text-[#050505] shadow-[0_0_32px_rgba(246,179,23,0.35)] transition-transform hover:scale-105 lg:bottom-8 lg:right-8"
          aria-label="Open agent chat"
        >
          <MessageSquare className="size-6" />
        </button>
      )}

      <aside
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex w-full max-w-full flex-col overflow-hidden border-l border-white/[0.08] bg-[#080809]/95 backdrop-blur-xl transition-transform duration-300 sm:w-[400px] sm:max-w-[400px]",
          open ? "translate-x-0" : "translate-x-full",
        )}
      >
        <header className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-[#F6B317]/80 uppercase">
              Operator chat
            </p>
            <h3 className="font-heading text-lg font-semibold text-white">
              {agentName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onToggle}
            className="rounded-lg p-2 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-300"
            aria-label="Close chat"
          >
            <X className="size-5" />
          </button>
        </header>

        <div
          ref={scrollRef}
          className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto px-5 py-5"
        >
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                "flex min-w-0 gap-3",
                msg.role === "user" ? "flex-row-reverse" : "flex-row",
              )}
            >
              <div
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-xl",
                  msg.role === "user"
                    ? "bg-[#F6B317]/15 text-[#FFD970]"
                    : "bg-[#65D8FF]/10 text-[#65D8FF]",
                )}
              >
                {msg.role === "user" ? (
                  <User className="size-4" />
                ) : (
                  <AgentAvatar
                    name={agentName}
                    profileImageUrl={profileImageUrl}
                    size="sm"
                    className="size-8 rounded-xl ring-0"
                  />
                )}
              </div>
              <div
                className={cn(
                  "min-w-0 max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed",
                  msg.role === "user"
                    ? "bg-[#F6B317]/12 text-[#FFD970]"
                    : "bg-white/[0.04] text-zinc-300",
                )}
              >
                <ChatMessageContent content={msg.content} />
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <Loader2 className="size-4 animate-spin text-[#FFD970]" />
              {agentName} is thinking…
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="min-w-0 border-t border-white/[0.06] p-4"
        >
          <div className="flex min-w-0 gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Message ${agentName}…`}
              disabled={loading}
              className="h-11 min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-[#F6B317]/40"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-[#FFD970] to-[#F6B317] text-[#050505] disabled:opacity-40"
              aria-label="Send"
            >
              <Send className="size-4" />
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}
