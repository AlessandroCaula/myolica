import { defineSettings, defineWidget, FailedNote, formatAge, List, useNow, type InferSettings } from "@myolica/sdk";
import type { NewsData } from "./server";

const settings = defineSettings({
  feeds: {
    type: "list",
    item: "feed",
    named: true,
    placeholder: "https://example.com/rss",
    default:
      "Hacker News: https://news.ycombinator.com/rss; ANSA: https://www.ansa.it/sito/ansait_rss.xml; " +
      "BBC World: https://feeds.bbci.co.uk/news/world/rss.xml; The Local DK: https://www.thelocal.dk/feeds/rss.php",
    label: "Feeds",
    description:
      'RSS or Atom feed addresses; the name is shown on the feed\'s headlines. ' +
      'Example: "https://feeds.bbci.co.uk/news/world/rss.xml".',
  },
});

export type NewsSettings = InferSettings<typeof settings>;

export default defineWidget<NewsData>()({
  title: "News",
  description: "The latest headlines from your feeds; click one to open it.",
  source: "Your RSS/Atom feeds",
  // One list: a bigger panel shows more headlines (scale: false), so both sizes render the same way.
  // Below 2×1 a headline doesn't fit.
  sizes: { medium: { w: 2, h: 1 }, large: { w: 2, h: 2 } },
  defaultSize: "large",
  scale: false,
  settings,

  Component({ data }) {
    // Ages ("12 min") only need to move once a minute.
    const now = useNow(60_000).getTime();
    const items = data.headlines.map((h) => ({
      key: h.link,
      title: h.title,
      href: h.link,
      meta: h.time ? `${h.source} · ${formatAge(now - h.time)}` : h.source,
    }));
    return (
      <div className="sdk-col">
        <div className="sdk-fill">
          <List fill items={items} />
        </div>
        <FailedNote names={data.failed} />
      </div>
    );
  },
});
