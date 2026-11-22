// A small, tolerant RSS 2.0 / Atom reader: only what a headline list needs (title, link, time),
// so no XML library is needed. Unknown markup is ignored rather than rejected.

/** A feed's host, to name it when it has no name or title. */
export const hostOf = (url: string) => URL.parse(url)?.host ?? url;

export interface Headline {
  title: string;
  link: string;
  /** Publication time in ms, 0 when the feed doesn't say. */
  time: number;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Text content: CDATA unwrapped, inner tags dropped, entities decoded, whitespace collapsed. */
function text(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
      if (entity[0] !== "#") return ENTITIES[entity.toLowerCase()] ?? match;
      const code = entity[1] === "x" || entity[1] === "X" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return code <= 0x10ffff ? String.fromCodePoint(code) : match; // the highest code point there is
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** The content of the first `<name …>…</name>` in `xml`. */
function element(xml: string, name: string): string | undefined {
  return new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(xml)?.[1];
}

/** RSS: `<link>url</link>`. Atom: `<link href="url"/>`, preferring rel="alternate" (or no rel). */
function linkOf(entry: string): string {
  const rss = element(entry, "link");
  if (rss && text(rss)) return text(rss);
  for (const [tag] of entry.matchAll(/<link\b[^>]*>/gi)) {
    const rel = /\brel="([^"]*)"/i.exec(tag)?.[1];
    const href = /\bhref="([^"]*)"/i.exec(tag)?.[1];
    if (href && (!rel || rel === "alternate")) return text(href);
  }
  return "";
}

/** The feed's own title and its headlines (only those with a title and an http(s) link). */
export function parseFeed(xml: string): { title: string; headlines: Headline[] } {
  const entries = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? [];
  // The feed's title is the first <title> before any entry.
  const firstEntry = xml.search(/<(item|entry)[\s>]/i);
  const head = firstEntry === -1 ? xml : xml.slice(0, firstEntry);
  const headlines: Headline[] = [];
  for (const entry of entries) {
    const title = text(element(entry, "title") ?? "");
    const link = linkOf(entry);
    if (!title || !/^https?:\/\//.test(link)) continue;
    const date =
      element(entry, "pubDate") ??
      element(entry, "published") ??
      element(entry, "updated") ??
      element(entry, "dc:date");
    const time = date ? Date.parse(text(date)) : NaN;
    headlines.push({ title, link, time: Number.isFinite(time) ? time : 0 });
  }
  return { title: text(element(head, "title") ?? ""), headlines };
}
