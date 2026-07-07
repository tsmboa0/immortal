type Segment =
  | { kind: "text"; value: string }
  | { kind: "link"; href: string; label: string };

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeHref(url: string): string {
  return url.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

/** Strip trailing punctuation often glued on from markdown, e.g. `...ee)`. */
function cleanTrailingUrlPunctuation(url: string): string {
  return url.replace(/[)\]}>"',.;:!?]+$/g, "");
}

function segmentBareUrls(text: string): Segment[] {
  if (!text) return [];
  const urlPattern = /https?:\/\/[^\s]+/g;
  const segments: Segment[] = [];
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

function segmentMarkdownLinks(text: string): Segment[] {
  const markdownLink = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  const segments: Segment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = markdownLink.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push(...segmentBareUrls(text.slice(lastIndex, match.index)));
    }
    segments.push({
      kind: "link",
      href: cleanTrailingUrlPunctuation(match[2]),
      label: match[1],
    });
    lastIndex = markdownLink.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push(...segmentBareUrls(text.slice(lastIndex)));
  }

  return segments.length > 0 ? segments : [{ kind: "text", value: text }];
}

function renderTextSegment(text: string): string {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts
    .map((part) => {
      const boldMatch = /^\*\*([^*]+)\*\*$/.exec(part);
      if (boldMatch) return `<b>${escapeHtml(boldMatch[1])}</b>`;
      return escapeHtml(part);
    })
    .join("");
}

function segmentsToHtml(segments: Segment[]): string {
  return segments
    .map((segment) =>
      segment.kind === "link"
        ? `<a href="${escapeHref(segment.href)}">${escapeHtml(segment.label)}</a>`
        : renderTextSegment(segment.value),
    )
    .join("");
}

/** Convert agent markdown-ish replies into Telegram HTML (links + bold). */
export function formatAgentReplyForTelegram(text: string): string {
  const segments = segmentMarkdownLinks(text);
  return segmentsToHtml(segments);
}

const TELEGRAM_MAX_MESSAGE = 4000;

/** Split long plain text on paragraph boundaries before HTML formatting. */
export function splitPlainTextForTelegram(text: string, maxLen = 3500): string[] {
  if (text.length <= maxLen) return [text];

  const parts: string[] = [];
  let remaining = text;

  while (remaining.length > maxLen) {
    let splitAt = remaining.lastIndexOf("\n\n", maxLen);
    if (splitAt < maxLen * 0.4) {
      splitAt = remaining.lastIndexOf("\n", maxLen);
    }
    if (splitAt < maxLen * 0.4) {
      splitAt = maxLen;
    }
    parts.push(remaining.slice(0, splitAt).trimEnd());
    remaining = remaining.slice(splitAt).trimStart();
  }

  if (remaining.length > 0) parts.push(remaining);
  return parts.filter(Boolean);
}

export function formatAgentReplyChunks(text: string): string[] {
  return splitPlainTextForTelegram(text).map(formatAgentReplyForTelegram);
}

export { TELEGRAM_MAX_MESSAGE };
