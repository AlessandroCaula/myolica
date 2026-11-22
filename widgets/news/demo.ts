// Invented headlines for the README's pictures (demo mode): real ones change on every run and can be about anything.
// Credited to the feeds in the settings, in turn, as the real interleaved list is.

import { type DemoContext, parseNamedList } from "@myolica/sdk/server";
import { hostOf } from "./feed";
import type { NewsSettings } from "./widget";

const MINUTE = 60_000;

/** Neutral, made-up stories, newest first, with how long ago each came out. */
const STORIES: [title: string, ago: number][] = [
  ["A tiny e-ink display that runs for a year on one charge", 12],
  ["A weather station built from a Raspberry Pi and spare parts", 34],
  ["Why the next generation of laptops will run cooler", 58],
  ["The quiet return of the mechanical keyboard", 85],
  ["How a small team rebuilt their app to start in under a second", 120],
  ["A beginner's guide to self-hosting your own photos", 160],
  ["New solar panels turn more of the sun's light into power", 205],
  ["Inside the museum that keeps old video games playable", 250],
  ["What people keep on their always-on desk monitors", 300],
  ["Scientists map the sea floor with a fleet of small drones", 360],
  ["A look at the font that made its way onto every street sign", 420],
  ["Open-source maps reach a new milestone", 480],
];

export function demo({ settings, now }: DemoContext<NewsSettings>) {
  const feeds = parseNamedList(settings.feeds);
  const sourceOf = (i: number) => {
    const feed = feeds[i % Math.max(feeds.length, 1)];
    return feed?.name ?? (feed ? hostOf(feed.value) : "News");
  };
  return {
    headlines: STORIES.map(([title, ago], i) => ({
      title,
      link: `https://example.com/news/${i + 1}`,
      time: now - ago * MINUTE,
      source: sourceOf(i),
    })),
    failed: [] as string[],
  };
}
