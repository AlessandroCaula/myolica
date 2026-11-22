import { type DataOf, defineServer, type ServerContext } from "@myolica/sdk/server";
import { demo } from "./demo";
import { loadGitHub, type PassedCommits, RefusedToken } from "./github";
import { GROUP_NAMES, type Groups, shownGroups } from "./items";
import { GITHUB_KEY, type PullRequestsSettings } from "./widget";

const DAY = 24 * 60 * 60 * 1000;

/** What's shown: the groups, or why there are none (no token yet, or GitHub refused it). */
export type Result = { token: "ok"; groups: Groups; failed: string[] } | { token: "missing" } | { token: "refused" };

const server = defineServer({
  // Reviews and checks move within minutes, not seconds. One search request each time, plus one per open pull request
  // of yours whose Actions runs haven't all passed, when the token can't read checks (a fine-grained one).
  interval: "5m",
  minInterval: "1m",
  initialState: (): PassedCommits => new Set(),

  async fetch({
    settings,
    state,
    signal,
    secret,
    reportKey,
  }: ServerContext<PullRequestsSettings, PassedCommits>): Promise<Result> {
    const token = secret(GITHUB_KEY);
    if (!token) return { token: "missing" };
    const groups = shownGroups(settings);
    try {
      const found = await loadGitHub(token, groups, new Date(Date.now() - settings.mergedDays * DAY), state, signal);
      reportKey(GITHUB_KEY, true);
      return { token: "ok", groups: found.groups, failed: found.failed.map((group) => GROUP_NAMES[group]) };
    } catch (err) {
      if (!(err instanceof RefusedToken)) throw err;
      reportKey(GITHUB_KEY, false);
      return { token: "refused" };
    }
  },
  demo,
});

export default server;
export type PullRequestsData = DataOf<typeof server>;
