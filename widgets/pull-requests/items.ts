// What the widget shows, the same for any code-hosting service: each service's file (github.ts, forgejo.ts) turns its own
// answers into these, so another service (GitLab) is one more small file, not another widget.

/** The services to choose from. */
export const SERVICES = ["GitHub", "Codeberg"] as const;
export type Service = (typeof SERVICES)[number];
/** The service a widget's settings name. */
export const serviceOf = (settings: { service: string }): Service =>
  settings.service === "Codeberg" ? "Codeberg" : "GitHub";

/** The newest items sent per group: more than any layout shows. */
export const PER_GROUP = 10;

/** Thrown when the service refuses the token (wrong, expired or revoked). */
export class RefusedToken extends Error {}

/** The groups, in the order they're shown: what needs you first. */
export const GROUPS = ["review", "mine", "assigned", "merged"] as const;
export type Group = (typeof GROUPS)[number];

export const GROUP_NAMES = {
  review: "Review requests",
  mine: "Your pull requests",
  assigned: "Assigned issues",
  merged: "Merged",
} as const satisfies Record<Group, string>;

/** How an open pull request's checks went. */
export type Checks = "pass" | "pending" | "fail";
/** Several results as one: failed if any failed, else running if any still runs, else passed. */
export function combine(results: readonly (Checks | undefined)[]): Checks | undefined {
  for (const result of ["fail", "pending", "pass"] as const) if (results.includes(result)) return result;
  return undefined;
}

/** What the reviews of an open pull request say. */
export type Review = "approved" | "changes" | "waiting";

/** A pull request or an issue. */
export interface Item {
  url: string;
  title: string;
  /** "owner/name". */
  repo: string;
  number: number;
  /** Last updated, or merged for a merged one (ms). */
  at: number;
  /** Who opened it, when it's not you. */
  author?: string;
  draft?: boolean;
  checks?: Checks;
  review?: Review;
  /** An open pull request that conflicts with its base branch. */
  conflicts?: boolean;
}

/** A group's newest items, and how many it has in all (more than are sent). */
export interface ItemGroup {
  total: number;
  items: Item[];
}

/** What can fail to load on its own: a group, or the checks, reviews and conflicts of your pull requests. */
export type Part = Group | "state";
export const PART_NAMES = { ...GROUP_NAMES, state: "Checks and reviews" } as const satisfies Record<Part, string>;

/** The groups the settings ask for; one switched off is left out. */
export type Groups = Partial<Record<Group, ItemGroup>>;

/** The groups shown: assigned issues when they're on, merged ones when their number of days isn't 0. */
export const shownGroups = (settings: { issues: boolean; mergedDays: number }): Group[] =>
  GROUPS.filter((group) => (group === "assigned" ? settings.issues : group !== "merged" || settings.mergedDays > 0));

/** One of your pull requests that needs you to act: its checks failed, it has conflicts, or a reviewer asked for changes. */
export const needsFix = (item: Item) => item.checks === "fail" || item.conflicts === true || item.review === "changes";

/** What waits for you: reviews you're asked for, and your pull requests that need a fix. */
export function waiting(groups: Groups): { reviews: number; toFix: number } {
  return { reviews: groups.review?.total ?? 0, toFix: groups.mine?.items.filter(needsFix).length ?? 0 };
}
