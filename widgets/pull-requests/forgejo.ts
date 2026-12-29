// Codeberg, through the API of Forgejo, the software it runs. One search per group finds what involves you in every
// repository your token can read. A search says nothing about checks, reviews or conflicts, so each of your own open
// pull requests takes three small requests more.

import { fetchJson, fetchJsonPage, HttpError, loadEach } from "@myolica/sdk/server";
import {
  type Checks,
  combine,
  type Group,
  type Groups,
  type Item,
  type Part,
  PER_GROUP,
  RefusedToken,
  type Review,
} from "./items";

const API = "https://codeberg.org/api/v1";

/** The most Codeberg sends at a time. */
const PAGE = 50;
/** Where reading a longer list stops: no real one gets there, and each page of a search is up to 2 MB. */
const MAX_PAGES = 6;
/** The time merged ones get: a long list on a slow day mustn't use up the whole update's. */
const MERGED_TIMEOUT_MS = 8_000;

/** The address of a group's search; the token's owner is who "created", "assigned"… are about. */
export function searchUrl(group: Group, mergedSince: Date): string {
  const all: Record<Group, Record<string, string>> = {
    review: { type: "pulls", state: "open", review_requested: "true" },
    mine: { type: "pulls", state: "open", created: "true" },
    assigned: { type: "issues", state: "open", assigned: "true" },
    // Merging updates it, so nothing merged since then is missed.
    merged: { type: "pulls", state: "closed", created: "true", since: mergedSince.toISOString() },
  };
  const limit = String(group === "merged" ? PAGE : PER_GROUP);
  return `${API}/repos/issues/search?${new URLSearchParams({ ...all[group], sort: "recentupdate", limit })}`;
}

/** A search result: an issue or a pull request (Forgejo's pull requests are issues with more). */
export interface Found {
  number?: number;
  title?: string;
  html_url?: string;
  updated_at?: string;
  user?: { login?: string } | null;
  assignees?: { login?: string }[] | null;
  repository?: { full_name?: string } | null;
  pull_request?: { draft?: boolean; merged_at?: string | null } | null;
}

/** "owner/name" as Forgejo writes it, safe in an address. */
const REPO = /^[\w.-]+\/[\w.-]+$/;

/** A search result as an item; undefined for anything incomplete. */
function item(found: Found, group: Group): Item | undefined {
  const { title, html_url: url, number, pull_request: pull } = found;
  const repo = found.repository?.full_name ?? "";
  const at = Date.parse((group === "merged" ? pull?.merged_at : found.updated_at) ?? "");
  if (!title || !url?.startsWith("https://") || number === undefined || !REPO.test(repo) || Number.isNaN(at))
    return undefined;
  const author = found.user?.login;
  // Your own name isn't repeated. An issue assigned to its author is taken as yours: asking who you are would need
  // one more permission.
  const own = group === "mine" || group === "merged" || found.assignees?.some(({ login }) => login === author);
  return {
    url,
    title,
    repo,
    number,
    at,
    ...(author && !own && { author }),
    ...(group === "mine" && pull?.draft && { draft: true }),
  };
}

/** A search's results as items, newest first; of the closed ones, only those merged since then. */
export function itemsOf(found: readonly Found[], group: Group, mergedSince: Date): Item[] {
  return found
    .flatMap((one) => item(one, group) ?? [])
    .filter(({ at }) => group !== "merged" || at >= mergedSince.getTime())
    .sort((a, b) => b.at - a.at);
}

const CHECKS: Record<string, Checks> = {
  success: "pass",
  warning: "pass",
  pending: "pending",
  failure: "fail",
  error: "fail",
};

/** A commit's checks: each one's result, and the state Forgejo gives them together. */
export interface Status {
  state?: string;
  total_count?: number;
  statuses?: { status?: string }[] | null;
}

/**
 * A commit's checks together. Without any, Forgejo still says "pending": only the count tells. Its "warning" hides
 * checks that still run, so each check is looked at too.
 */
export const checksOf = ({ state = "", total_count, statuses }: Status): Checks | undefined =>
  total_count ? combine([CHECKS[state], ...(statuses ?? []).map(({ status = "" }) => CHECKS[status])]) : undefined;

export interface ForgejoReview {
  state?: string;
  dismissed?: boolean;
  user?: { login?: string } | null;
  team?: { name?: string } | null;
}

/** What the reviews say together: each reviewer's last word counts, comments don't. */
export function reviewOf(reviews: readonly ForgejoReview[]): Review | undefined {
  const words: Record<string, Review> = {
    REQUEST_CHANGES: "changes",
    REQUEST_REVIEW: "waiting",
    APPROVED: "approved",
  };
  const latest = new Map<string, Review>();
  // Oldest first, as Forgejo lists them.
  for (const { state = "", dismissed, user, team } of reviews) {
    const word = words[state];
    if (word && !dismissed) latest.set(user ? `user ${user.login}` : `team ${team?.name}`, word);
  }
  const said = [...latest.values()];
  return (["changes", "waiting", "approved"] as const).find((word) => said.includes(word));
}

/** A whole list, page after page (one at a time: the next is only needed when this one is full). */
async function allPages<T>(url: string, signal: AbortSignal, headers: Record<string, string>): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data, total } = await fetchJsonPage<T[]>(`${url}&page=${page}`, signal, headers);
    all.push(...data);
    if (data.length < PAGE || all.length >= (total ?? Number.POSITIVE_INFINITY)) break;
  }
  return all;
}

/**
 * Your pull requests Codeberg called not mergeable at the last update, by address and last commit. It also says so
 * for the seconds it takes to look for conflicts after a push, so only one still not mergeable at the next update is
 * said to conflict.
 */
export type Unmergeable = Set<string>;

/** One of your open pull requests with its checks and reviews, and whether anything of it couldn't be read. */
async function withState(pr: Item, headers: Record<string, string>, signal: AbortSignal) {
  let incomplete = false;
  /** Undefined when it fails: one pull request (a repository you can't fully read) mustn't take the others down. */
  const orMissing = <T>(request: Promise<T>) =>
    request.catch((err: unknown) => {
      // Out of time: the update as a whole failed, and the last good one stays on screen.
      if (signal.aborted) throw err;
      incomplete = true;
      return undefined;
    });
  const url = `${API}/repos/${pr.repo}`;
  const [pull, reviews] = await Promise.all([
    orMissing(
      fetchJson<{ mergeable?: boolean; head?: { sha?: string } }>(`${url}/pulls/${pr.number}`, signal, headers),
    ),
    orMissing(allPages<ForgejoReview>(`${url}/pulls/${pr.number}/reviews?limit=${PAGE}`, signal, headers)),
  ]);
  const sha = pull?.head?.sha ?? "";
  const status = /^[0-9a-f]{40,64}$/.test(sha)
    ? await orMissing(fetchJson<Status>(`${url}/commits/${sha}/status?limit=${PAGE}`, signal, headers))
    : undefined;
  const checks = status && checksOf(status);
  const review = reviews && reviewOf(reviews);
  return {
    item: { ...pr, ...(checks && { checks }), ...(review && { review }) },
    // A draft is never "mergeable", conflicts or not.
    unmergeable: pull?.mergeable === false && !pr.draft ? `${pr.url} ${sha}` : undefined,
    unread: !pull,
    incomplete,
  };
}

/** Your open pull requests with their state; `unmergeable` is brought up to date for the next time. */
export async function withStates(
  prs: readonly Item[],
  unmergeable: Unmergeable,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<{ items: Item[]; incomplete: boolean }> {
  const results = await Promise.all(prs.map((pr) => withState(pr, headers, signal)));
  const items = results.map(({ item, unmergeable: key }) =>
    key && unmergeable.has(key) ? { ...item, conflicts: true } : item,
  );
  // One that couldn't be read this time is remembered as it was.
  const unread = results.filter((result) => result.unread).map(({ item }) => `${item.url} `);
  const kept = [...unmergeable].filter((key) => unread.some((start) => key.startsWith(start)));
  unmergeable.clear();
  for (const key of [...kept, ...results.map((result) => result.unmergeable)]) if (key) unmergeable.add(key);
  return { items, incomplete: results.some((result) => result.incomplete) };
}

/** Each group's items, and what couldn't be loaded; throws when every search failed or time ran out. */
export async function loadCodeberg(
  token: string,
  groups: readonly Group[],
  mergedSince: Date,
  unmergeable: Unmergeable,
  signal: AbortSignal,
  mergedTimeout = MERGED_TIMEOUT_MS,
): Promise<{ groups: Groups; failed: Part[] }> {
  const headers = { Authorization: `token ${token}`, "User-Agent": "Myolica" };
  const search = async (group: Group) => {
    const url = searchUrl(group, mergedSince);
    if (group === "merged") {
      // Counted here: the search counts every closed one, merged or not.
      const limited = AbortSignal.any([signal, AbortSignal.timeout(mergedTimeout)]);
      const items = itemsOf(await allPages<Found>(url, limited, headers), group, mergedSince);
      return { total: items.length, items: items.slice(0, PER_GROUP) };
    }
    const { data, total } = await fetchJsonPage<Found[]>(url, signal, headers);
    const items = itemsOf(data, group, mergedSince);
    return { total: total ?? items.length, items };
  };
  const { loaded } = await loadEach(groups, search, String).catch((err: unknown) => {
    // Every search failed: a wrong token fails them all.
    if (err instanceof HttpError && err.status === 401) throw new RefusedToken("Codeberg refused the token");
    throw err;
  });
  signal.throwIfAborted();
  const found: Groups = Object.fromEntries(loaded.map(({ item, result }) => [item, result]));
  const failed: Part[] = groups.filter((group) => !found[group]);
  if (found.mine) {
    const { items, incomplete } = await withStates(found.mine.items, unmergeable, headers, signal);
    found.mine.items = items;
    if (incomplete) failed.push("state");
  }
  return { groups: found, failed };
}
