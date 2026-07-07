const NEWS_FEEDS = [
  {
    name: "Casper Blog",
    url: "https://www.casperlabs.io/blog/rss.xml",
  },
  {
    name: "Casper Medium",
    url: "https://medium.com/feed/caspernetwork",
  },
];

function googleNewsFeedUrl(query: string) {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
}

function extractRssItems(xml: string, limit: number) {
  const items: { title: string; link: string; pubDate?: string; snippet: string }[] =
    [];
  const itemRegex = /<item[\s\S]*?<\/item>/gi;
  const chunks = xml.match(itemRegex) ?? [];

  for (const chunk of chunks.slice(0, limit)) {
    const title = chunk.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim();
    const link = chunk.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1]?.trim();
    const pubDate = chunk.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1]?.trim();
    const desc =
      chunk.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1]?.trim() ??
      "";
    const snippet = desc
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 200);

    if (title && link) {
      items.push({
        title: title.replace(/<!\[CDATA\[|\]\]>/g, ""),
        link: link.replace(/<!\[CDATA\[|\]\]>/g, ""),
        pubDate,
        snippet,
      });
    }
  }

  return items;
}

export async function fetchNews(query?: string, limit = 8) {
  const results: {
    source: string;
    title: string;
    link: string;
    pubDate?: string;
    snippet: string;
  }[] = [];

  const q = query?.toLowerCase().trim();
  const feeds = [...NEWS_FEEDS];
  if (q && query) {
    feeds.unshift({
      name: "Google News",
      url: googleNewsFeedUrl(query.trim()),
    });
  } else {
    feeds.unshift({
      name: "Google News",
      url: googleNewsFeedUrl("Casper blockchain cryptocurrency"),
    });
  }

  for (const feed of feeds) {
    try {
      const res = await fetch(feed.url, {
        headers: { "User-Agent": "Immortal-Agent/1.0" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const xml = await res.text();
      const items = extractRssItems(xml, limit);
      for (const item of items) {
        if (
          q &&
          !item.title.toLowerCase().includes(q) &&
          !item.snippet.toLowerCase().includes(q)
        ) {
          continue;
        }
        results.push({ source: feed.name, ...item });
      }
    } catch {
      /* try next feed */
    }
  }

  return {
    query: query ?? null,
    count: results.length,
    articles: results.slice(0, limit),
  };
}
