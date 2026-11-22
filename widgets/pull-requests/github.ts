// GitHub: one GraphQL request with a search per group. Search finds what involves you in every repository your
// token can read, so there's nothing to list in the settings. A fine-grained token can't read check runs (GitHub gives
// that only to apps), so your pull requests' checks come from their GitHub Actions runs and commit statuses instead.

import { fetchJson, HttpError, postJson } from "@myolica/sdk/server";
import type { Checks, Group, Groups, Item, Review } from "./items";

const API = "https://api.github.com";

/** The newest items sent per group: more than any layout shows. */
export const PER_GROUP = 10;
/**
 * Merged ones asked for: search can't sort by merge date, only by last update (a comment after merging counts), so
 * more are fetched and the most recently merged `PER_GROUP` kept.
 */
const MERGED_FETCHED = 30;

/** The search for each group (GitHub's search syntax; `@me` is the token's owner). */
export function searches(groups: readonly Group[], mergedSince: Date): Partial<Record<Group, string>> {
  const open = "is:open archived:false sort:updated-desc";
  const all: Record<Group, string> = {
    review: `is:pr review-requested:@me ${open}`,
    mine: `is:pr author:@me ${open}`,
    assigned: `is:issue assignee:@me ${open}`,
    merged: `is:pr is:merged author:@me merged:>=${mergedSince.toISOString().slice(0, 10)} sort:updated-desc`,
  };
  return Object.fromEntries(groups.map((group) => [group, all[group]]));
}

const BASE = "title url number updatedAt author { login } repository { nameWithOwner }";
/**
 * What's shown of your own open pull requests: their state. The rollup and the statuses are asked for apart: a field
 * the token can't read empties its whole commit, and the other must survive that.
 */
const STATE = `isDraft reviewDecision mergeable headRefOid
  rollup: commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
  statuses: commits(last: 1) { nodes { commit { status { state } } } }`;

/** Each group's fields: only your pull requests need their state, only merged ones when they were merged. */
function fields(group: Group): string {
  if (group === "assigned") return `... on Issue { ${BASE} }`;
  const extra = group === "mine" ? STATE : group === "merged" ? "mergedAt" : "";
  return `... on PullRequest { ${BASE} ${extra} }`;
}

/** One GraphQL query with a search per group, named after it. */
export function query(searchFor: Partial<Record<Group, string>>): string {
  const parts = (Object.entries(searchFor) as [Group, string][]).map(
    ([group, search]) =>
      `${group}: search(type: ISSUE, first: ${group === "merged" ? MERGED_FETCHED : PER_GROUP}, query: ${JSON.stringify(search)}) ` +
      `{ issueCount nodes { ${fields(group)} } }`,
  );
  return `query { viewer { login } ${parts.join(" ")} }`;
}

interface Node {
  title?: string;
  url?: string;
  number?: number;
  updatedAt?: string;
  mergedAt?: string | null;
  author?: { login?: string } | null;
  repository?: { nameWithOwner?: string };
  isDraft?: boolean;
  reviewDecision?: "APPROVED" | "CHANGES_REQUESTED" | "REVIEW_REQUIRED" | null;
  /** UNKNOWN while GitHub is still working it out (just after a push). */
  mergeable?: "MERGEABLE" | "CONFLICTING" | "UNKNOWN";
  /** The last commit's id. */
  headRefOid?: string;
  /** Every check, check runs included: refused to a fine-grained token, which can't read check runs. */
  rollup?: LastCommit<{ statusCheckRollup?: State }>;
  /** Commit statuses (CI services that report as statuses), readable with "Commit statuses". */
  statuses?: LastCommit<{ status?: State }>;
  /** Not GitHub's: what the last commit's GitHub Actions runs say, filled in by `addActions`. */
  actions?: Checks;
}

type State = { state?: string } | null;
/** The pull request's last commit; null where the token can't read a field asked for. */
type LastCommit<Fields> = { nodes?: ({ commit?: Fields } | null)[] };
const last = <Fields>(commits: LastCommit<Fields> | undefined) => commits?.nodes?.[0];

export interface Answer {
  data?: { viewer?: { login?: string } } & Partial<
    Record<Group, { issueCount?: number; nodes?: (Node | null)[] } | null>
  >;
  errors?: { message?: string }[];
}

const CHECKS: Record<string, Checks> = {
  SUCCESS: "pass",
  PENDING: "pending",
  EXPECTED: "pending",
  FAILURE: "fail",
  ERROR: "fail",
};
const REVIEWS: Record<string, Review> = {
  APPROVED: "approved",
  CHANGES_REQUESTED: "changes",
  REVIEW_REQUIRED: "waiting",
};

/** Several results as one: failed if any failed, else running if any still runs, else passed. */
export function combine(results: readonly (Checks | undefined)[]): Checks | undefined {
  for (const result of ["fail", "pending", "pass"] as const) if (results.includes(result)) return result;
  return undefined;
}

/** A GitHub Actions run: `conclusion` once it's `completed`. */
interface Run {
  status?: string;
  conclusion?: string | null;
}

/** A run as a result; a cancelled or skipped one says nothing (a newer run usually replaced it). */
export function runResult({ status, conclusion }: Run): Checks | undefined {
  if (status !== "completed") return "pending";
  if (conclusion === "success" || conclusion === "neutral") return "pass";
  if (conclusion === "cancelled" || conclusion === "skipped" || conclusion === "stale") return undefined;
  return "fail";
}

/** The token couldn't read the rollup: its commit is null. (A commit without checks has a null rollup instead.) */
const rollupRefused = (node: Node) => last(node.rollup) === null;

/** The last commit's checks: the rollup when the token can read it, else its Actions runs and commit statuses together. */
function checksOf(node: Node): Checks | undefined {
  const rollup = CHECKS[last(node.rollup)?.commit?.statusCheckRollup?.state ?? ""];
  return rollup ?? combine([CHECKS[last(node.statuses)?.commit?.status?.state ?? ""], node.actions]);
}

/**
 * A search result as an item; undefined for anything incomplete (a repository the token can't fully read). Only your
 * own open pull requests carry their state: nothing else shows it, and a change nobody sees would be sent again.
 */
function item(node: Node, group: Group, viewer: string | undefined): Item | undefined {
  const { title, url, number, repository } = node;
  const at = Date.parse((group === "merged" && node.mergedAt) || node.updatedAt || "");
  if (!title || !url?.startsWith("https://") || number === undefined || !repository?.nameWithOwner || Number.isNaN(at))
    return undefined;
  const author = node.author?.login;
  const base = {
    url,
    title,
    repo: repository.nameWithOwner,
    number,
    at,
    ...(author && author !== viewer && { author }),
  };
  if (group !== "mine") return base;
  const checks = checksOf(node);
  return {
    ...base,
    ...(node.isDraft && { draft: true }),
    ...(checks && { checks }),
    ...(node.reviewDecision && { review: REVIEWS[node.reviewDecision] }),
    ...(node.mergeable === "CONFLICTING" && { conflicts: true }),
  };
}

/**
 * GitHub's answer as groups, each newest first, and the groups whose search failed (GraphQL leaves them out of a
 * normal answer: they're said, not shown as empty).
 */
export function groupsOf(answer: Answer, groups: readonly Group[]): { groups: Groups; failed: Group[] } {
  const viewer = answer.data?.viewer?.login;
  const found: Groups = {};
  const failed: Group[] = [];
  for (const group of groups) {
    const result = answer.data?.[group];
    if (!result) {
      failed.push(group);
      continue;
    }
    const items = (result.nodes ?? [])
      .flatMap((node) => (node && item(node, group, viewer)) || [])
      .sort((a, b) => b.at - a.at);
    found[group] = { total: result.issueCount ?? items.length, items: items.slice(0, PER_GROUP) };
  }
  return { groups: found, failed };
}

/** Thrown when GitHub refuses the token (wrong, expired or revoked). */
export class RefusedToken extends Error {}

/** "owner/name" as GitHub writes it, safe in an address. */
const REPO = /^[\w.-]+\/[\w.-]+$/;

/**
 * Commits whose Actions runs all passed, kept between updates: a passed commit stays passed, so its runs aren't asked
 * for again. Not a failed one: re-running the failed jobs can still turn the same commit green.
 */
export type PassedCommits = Set<string>;

/**
 * Your open pull requests' GitHub Actions runs, where the token couldn't read the rollup (a fine-grained one): one
 * small request each (at most `PER_GROUP`), except commits known to have passed. Without the token's "Actions"
 * permission they're refused, and the checks stay unknown.
 */
async function addActions(
  nodes: readonly Node[],
  passed: PassedCommits,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  const heads = new Set<string>();
  await Promise.all(
    nodes.map(async (node) => {
      const { headRefOid: sha = "", repository } = node;
      const repo = repository?.nameWithOwner ?? "";
      if (!rollupRefused(node) || !REPO.test(repo) || !/^[0-9a-f]{40}$/.test(sha)) return;
      heads.add(sha);
      if (passed.has(sha)) {
        node.actions = "pass";
        return;
      }
      // A commit has a run per workflow: a handful.
      const url = `${API}/repos/${repo}/actions/runs?head_sha=${sha}&per_page=10`;
      const answer = await fetchJson<{ workflow_runs?: Run[] }>(url, signal, headers).catch(() => undefined);
      node.actions = combine((answer?.workflow_runs ?? []).map(runResult));
      if (node.actions === "pass") passed.add(sha);
    }),
  );
  // Only the pull requests' current commits are kept.
  for (const sha of passed) if (!heads.has(sha)) passed.delete(sha);
}

export async function loadGitHub(
  token: string,
  groups: readonly Group[],
  mergedSince: Date,
  passed: PassedCommits,
  signal: AbortSignal,
) {
  const headers = { Authorization: `bearer ${token}`, "User-Agent": "Myolica" };
  let answer: Answer;
  try {
    answer = await postJson<Answer>(`${API}/graphql`, { query: query(searches(groups, mergedSince)) }, signal, headers);
  } catch (err) {
    // Only 401: GitHub also answers 403 when requests come too fast, which says nothing about the token.
    if (err instanceof HttpError && err.status === 401) throw new RefusedToken("GitHub refused the token");
    throw err;
  }
  // GraphQL reports a failed search inside a normal answer.
  if (!answer.data) throw new Error(`GitHub: ${answer.errors?.[0]?.message?.slice(0, 80) ?? "no answer"}`);
  await addActions(
    (answer.data.mine?.nodes ?? []).filter((node) => node !== null),
    passed,
    headers,
    signal,
  );
  return groupsOf(answer, groups);
}
