import { type DataOf, defineServer, type ServerContext } from "@myolica/sdk/server";
import { demo } from "./demo";
import { loadCodeberg, type Unmergeable } from "./forgejo";
import { loadGitHub, type PassedCommits } from "./github";
import { type Groups, PART_NAMES, type Part, RefusedToken, type Service, serviceOf, shownGroups } from "./items";
import { CODEBERG_KEY, GITHUB_KEY, type PullRequestsSettings } from "./widget";

const DAY = 24 * 60 * 60 * 1000;

/**
 * What's shown: the groups, or why there are none (no token yet, or the service refused it). With the service it's
 * from: the settings may already name another one, whose first update hasn't come (or failed).
 */
export type Result = { service: Service } & (
  | { token: "ok"; groups: Groups; failed: string[] }
  | { token: "missing" }
  | { token: "refused" }
);

/** What each service's file remembers between updates. */
interface State {
  passed: PassedCommits;
  unmergeable: Unmergeable;
}

const server = defineServer({
  // Reviews and checks move within minutes, not seconds. GitHub: one search request each time, plus one per open pull
  // request of yours whose Actions runs haven't all passed, when the token can't read checks (a fine-grained one).
  // Codeberg: a search per group, plus three requests per open pull request of yours.
  interval: "5m",
  minInterval: "1m",
  // Codeberg searches slowly when it's busy, and the state of your pull requests is asked for after that.
  timeout: "20s",
  initialState: (): State => ({ passed: new Set(), unmergeable: new Set() }),

  async fetch({
    settings,
    state,
    signal,
    secret,
    reportKey,
  }: ServerContext<PullRequestsSettings, State>): Promise<Result> {
    const service = serviceOf(settings);
    const codeberg = service === "Codeberg";
    const key = codeberg ? CODEBERG_KEY : GITHUB_KEY;
    const token = secret(key);
    if (!token) return { token: "missing", service };
    const groups = shownGroups(settings);
    const mergedSince = new Date(Date.now() - settings.mergedDays * DAY);
    try {
      const found = codeberg
        ? await loadCodeberg(token, groups, mergedSince, state.unmergeable, signal)
        : await loadGitHub(token, groups, mergedSince, state.passed, signal);
      reportKey(key, true);
      return { service, token: "ok", groups: found.groups, failed: found.failed.map((part: Part) => PART_NAMES[part]) };
    } catch (err) {
      if (!(err instanceof RefusedToken)) throw err;
      reportKey(key, false);
      return { token: "refused", service };
    }
  },
  demo,
});

export default server;
export type PullRequestsData = DataOf<typeof server>;
