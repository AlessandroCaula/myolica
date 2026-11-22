import { describe, expect, test } from "bun:test";
import { parseFeed } from "./feed";

describe("parseFeed", () => {
  test("reads an RSS feed: its title, and each item's title, link and time", () => {
    const xml = `<?xml version="1.0"?><rss><channel><title>DR Nyheder</title>
      <item><title><![CDATA[Storm &amp; regn]]></title><link>https://dr.dk/1</link><pubDate>Tue, 03 Nov 2026 10:00:00 GMT</pubDate></item>
      <item><title>Uden tid</title><link> https://dr.dk/2 </link></item>
    </channel></rss>`;
    expect(parseFeed(xml)).toEqual({
      title: "DR Nyheder",
      headlines: [
        { title: "Storm & regn", link: "https://dr.dk/1", time: Date.UTC(2026, 10, 3, 10) },
        { title: "Uden tid", link: "https://dr.dk/2", time: 0 },
      ],
    });
  });

  test("reads an Atom feed, preferring the alternate link", () => {
    const xml = `<feed><title type="text">Blog</title>
      <entry><title>Post</title><link rel="self" href="https://b.example/feed/1"/><link href="https://b.example/1"/><updated>2026-11-03T10:00:00Z</updated></entry>
    </feed>`;
    expect(parseFeed(xml).headlines).toEqual([
      { title: "Post", link: "https://b.example/1", time: Date.UTC(2026, 10, 3, 10) },
    ]);
  });

  test("decodes entities and drops tags inside titles", () => {
    const xml = `<rss><item><title>Caf&#233; &#x2014; <b>news</b>&nbsp;now</title><link>https://a.example/</link></item></rss>`;
    expect(parseFeed(xml).headlines[0]!.title).toBe("Café — news now");
  });

  test("a character code that doesn't exist stays as written, instead of failing the whole feed", () => {
    const xml = `<rss><item><title>Odd &#99999999; &#x110000; code</title><link>https://a.example/</link></item></rss>`;
    expect(parseFeed(xml).headlines[0]!.title).toBe("Odd &#99999999; &#x110000; code");
  });

  // Links from the internet are clicked on the dashboard: only web addresses.
  test("skips items without a title or without an http(s) link", () => {
    const xml = `<rss>
      <item><title>Script</title><link>javascript:alert(1)</link></item>
      <item><title></title><link>https://a.example/</link></item>
      <item><title>File</title><link>file:///etc/passwd</link></item>
    </rss>`;
    expect(parseFeed(xml).headlines).toEqual([]);
  });

  test("anything that isn't a feed gives no headlines, not an error", () => {
    expect(parseFeed("<html><body>Not found</body></html>")).toEqual({ title: "", headlines: [] });
  });
});
