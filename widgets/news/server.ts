import { defineServer, fetchText, loadEach, parseNamedList, type DataOf, type ServerContext } from "@myolica/sdk/server";
import { parseFeed, type Headline } from "./feed";
import type { NewsSettings } from "./widget";

/** Most headlines a panel can show; the rest isn't sent. */
const MAX_HEADLINES = 40;
const MAX_TITLE = 200;

const hostOf = (url: string) => URL.parse(url)?.host ?? url;

/**
 * Takes the newest headline of each feed in turn, so a busy feed (dozens of stories an hour) can't push the
 * others off the panel. The same story in two feeds is shown once.
 */
function interleave(feeds: (Headline & { source: string })[][]): (Headline & { source: string })[] {
  const queues = feeds.map((headlines) => [...headlines].sort((a, b) => b.time - a.time));
  const seen = new Set<string>();
  const out: (Headline & { source: string })[] = [];
  while (out.length < MAX_HEADLINES && queues.some((q) => q.length > 0)) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next && !seen.has(next.link)) {
        seen.add(next.link);
        out.push(next);
      }
    }
  }
  return out.slice(0, MAX_HEADLINES);
}

const server = defineServer({
  interval: "15m",
  // Feeds rarely change faster, and their servers deserve some politeness.
  minInterval: "5m",

  async fetch({ settings, signal }: ServerContext<NewsSettings>) {
    const feeds = parseNamedList(settings.feeds);
    if (feeds.length === 0) throw new Error("No feeds set");
    const { loaded, failed } = await loadEach(
      feeds,
      (feed) => fetchText(feed.value, signal).then(parseFeed),
      (feed) => feed.name ?? hostOf(feed.value),
    );
    const perFeed = loaded.map(({ item, result }) => {
      const source = item.name ?? (result.title || hostOf(item.value));
      return result.headlines.map((h) => ({ ...h, title: h.title.slice(0, MAX_TITLE), source }));
    });
    return { headlines: interleave(perFeed), failed };
  },
});

export default server;
export type NewsData = DataOf<typeof server>;
