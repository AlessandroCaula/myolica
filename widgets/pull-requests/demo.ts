// Invented pull requests and issues for the README's pictures (demo mode): the widget can't show anything without a
// token, and a real token would show its owner's work. Repositories and people are made up.

import type { DemoContext } from "@myolica/sdk/server";
import { type Groups, type Item, serviceOf, shownGroups } from "./items";
import type { Result } from "./server";
import type { PullRequestsSettings } from "./widget";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** An item `ago` ms before `now`, at a made-up address. */
function item(now: number, repo: string, number: number, title: string, ago: number, more: Partial<Item> = {}): Item {
  return {
    url: `https://github.com/acme/${repo}/pull/${number}`,
    title,
    repo: `acme/${repo}`,
    number,
    at: now - ago,
    ...more,
  };
}
/** The same, for an issue. */
function issue(...args: Parameters<typeof item>): Item {
  const pr = item(...args);
  return { ...pr, url: pr.url.replace("/pull/", "/issues/") };
}

export function demo({ settings, now }: DemoContext<PullRequestsSettings>): Result {
  const all: Required<Groups> = {
    review: {
      total: 3,
      items: [
        item(now, "web", 412, "Add dark mode to the settings page", 2 * HOUR, { author: "ana" }),
        item(now, "api", 88, "Cache user lookups for 5 minutes", 20 * HOUR, { author: "jonas" }),
        item(now, "dotfiles", 9, "Bump zsh plugins", 2 * DAY, { author: "dependabot" }),
      ],
    },
    mine: {
      total: 6,
      items: [
        item(now, "dashboard", 6, "Add a GitHub widget", 18 * MINUTE, { checks: "pending" }),
        item(now, "web", 415, "Fix the login redirect loop on Safari", HOUR, { checks: "fail" }),
        item(now, "api", 90, "Rate limit the export endpoint", 5 * HOUR, { review: "changes" }),
        item(now, "web", 401, "Move the footer links into a menu", DAY, { review: "approved", checks: "pass" }),
        item(now, "api", 86, "Split the settings module", DAY, { conflicts: true }),
        item(now, "notes", 3, "Try a new folder layout", 2 * DAY, { draft: true }),
      ],
    },
    assigned: {
      total: 4,
      items: [
        issue(now, "web", 398, "Search box loses focus after typing", 6 * HOUR, { author: "sam" }),
        issue(now, "api", 77, "Document the webhook payloads", 2 * DAY, { author: "sam" }),
        issue(now, "dashboard", 12, "Films widget", 5 * DAY, { author: "sam" }),
      ],
    },
    merged: {
      total: 3,
      items: [
        item(now, "dashboard", 5, "Focus timer widget", DAY),
        item(now, "web", 395, "Upgrade the build to Bun 1.4", 2 * DAY),
        item(now, "dashboard", 4, "Site monitor widget", 4 * DAY),
      ],
    },
  };
  // Only the merges of the last `mergedDays` days, as the real data.
  const merged = all.merged.items.filter((pr) => now - pr.at <= settings.mergedDays * DAY);
  all.merged = { total: merged.length, items: merged };
  // Only the groups the settings show, as the real data.
  return {
    service: serviceOf(settings),
    token: "ok",
    groups: Object.fromEntries(shownGroups(settings).map((group) => [group, all[group]])),
    failed: [],
  };
}
