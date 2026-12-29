import { afterEach, describe, expect, test } from "bun:test";
import { checksOf, type Found, itemsOf, loadCodeberg, reviewOf, searchUrl } from "./forgejo";
import { PER_GROUP, RefusedToken } from "./items";

const SINCE = new Date("2026-12-16T12:00:00Z");

const found = (fields: Partial<Found> = {}): Found => ({
  number: 7,
  title: "Fix the thing",
  html_url: "https://codeberg.org/me/app/pulls/7",
  updated_at: "2026-12-20T10:00:00+01:00",
  user: { login: "me" },
  assignees: null,
  repository: { full_name: "me/app" },
  pull_request: { draft: false, merged_at: null },
  ...fields,
});

test("each group has its own search", () => {
  expect(searchUrl("review", SINCE)).toContain("type=pulls&state=open&review_requested=true");
  expect(searchUrl("assigned", SINCE)).toContain("type=issues&state=open&assigned=true");
  expect(searchUrl("merged", SINCE)).toContain("since=2026-12-16T12%3A00%3A00.000Z");
});

describe("itemsOf", () => {
  test("newest first, incomplete ones left out, others named as the author", () => {
    const items = itemsOf(
      [
        found({ number: 1, user: { login: "ana" } }),
        found({ number: 2, updated_at: "2026-12-21T10:00:00Z", user: { login: "ana" } }),
        found({ number: 3, html_url: "javascript:alert(1)" }),
        found({ number: 4, repository: { full_name: "../../user" } }),
      ],
      "review",
      SINCE,
    );
    expect(items.map(({ number, author }) => [number, author])).toEqual([
      [2, "ana"],
      [1, "ana"],
    ]);
  });

  test("closed ones: only those merged since then, dated when they were merged", () => {
    const merged = (number: number, merged_at: string | null) => found({ number, pull_request: { merged_at } });
    const items = itemsOf(
      [merged(1, null), merged(2, "2026-12-01T10:00:00Z"), merged(3, "2026-12-18T10:00:00Z")],
      "merged",
      SINCE,
    );
    expect(items.map(({ number, at }) => [number, at])).toEqual([[3, Date.parse("2026-12-18T10:00:00Z")]]);
  });

  test("an assigned issue names its author, unless it's assigned to them", () => {
    const issue = (author: string) => found({ user: { login: author }, assignees: [{ login: "me" }] });
    const [own, other] = itemsOf([issue("me"), issue("sam")], "assigned", SINCE);
    expect(own?.author).toBeUndefined();
    expect(other?.author).toBe("sam");
  });
});

test("a commit without checks says nothing, though Forgejo calls it pending", () => {
  expect(checksOf({ state: "pending", total_count: 0 })).toBeUndefined();
  expect(checksOf({ state: "pending", total_count: 2 })).toBe("pending");
  expect(checksOf({ state: "failure", total_count: 2 })).toBe("fail");
  expect(checksOf({ state: "skipped", total_count: 1 })).toBeUndefined();
  // Forgejo's "warning" outranks a check that still runs.
  const statuses = [{ status: "warning" }, { status: "pending" }];
  expect(checksOf({ state: "warning", total_count: 2, statuses })).toBe("pending");
});

test("each reviewer's last word counts; comments and dismissed reviews don't", () => {
  const by = (login: string, state: string, dismissed = false) => ({ user: { login }, state, dismissed });
  expect(reviewOf([])).toBeUndefined();
  expect(reviewOf([by("ana", "COMMENT")])).toBeUndefined();
  expect(reviewOf([by("ana", "REQUEST_CHANGES"), by("ana", "APPROVED"), by("ana", "COMMENT")])).toBe("approved");
  expect(reviewOf([by("ana", "APPROVED"), by("sam", "REQUEST_CHANGES")])).toBe("changes");
  expect(reviewOf([by("ana", "APPROVED"), by("sam", "REQUEST_REVIEW")])).toBe("waiting");
  expect(reviewOf([by("ana", "REQUEST_CHANGES", true)])).toBeUndefined();
});

describe("loadCodeberg", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });
  type Answer = (url: URL, signal?: AbortSignal | null) => Response | Promise<Response>;
  /** Answers each request with the first entry whose text its address contains. */
  const answer = (answers: Record<string, Answer>) => {
    globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
      const match = Object.entries(answers).find(([part]) => String(url).includes(part));
      return match ? match[1](new URL(url), init?.signal) : new Response("{}", { status: 404 });
    }) as typeof fetch;
  };
  const load = (groups: Parameters<typeof loadCodeberg>[1], unmergeable = new Set<string>(), signal?: AbortSignal) =>
    loadCodeberg("t", groups, SINCE, unmergeable, signal ?? new AbortController().signal);
  const sha = "0123456789abcdef0123456789abcdef01234567";
  /** Two of your pull requests, the second a draft; neither mergeable. */
  const mine: Record<string, Answer> = {
    "created=true": () =>
      Response.json([found({ number: 1 }), found({ number: 2, pull_request: { draft: true } })], {
        headers: { "X-Total-Count": "12" },
      }),
    "/reviews": () => Response.json([{ state: "APPROVED", user: { login: "ana" } }]),
    "/pulls/": () => Response.json({ mergeable: false, head: { sha } }),
    "/status": () => Response.json({ state: "failure", total_count: 3 }),
  };
  /** A page of a list of `count` items. */
  const page = (url: URL, count: number, one: (i: number) => unknown) => {
    const size = Number(url.searchParams.get("limit"));
    const from = (Number(url.searchParams.get("page")) - 1) * size;
    const items = Array.from({ length: Math.max(0, Math.min(size, count - from)) }, (_, i) => one(from + i));
    return Response.json(items, { headers: { "X-Total-Count": String(count) } });
  };

  test("your pull requests get their state; a failed search is named", async () => {
    answer({ ...mine, "assigned=true": () => new Response("", { status: 500 }) });
    const { groups, failed } = await load(["mine", "assigned"]);
    expect(failed).toEqual(["assigned"]);
    expect(groups.mine?.total).toBe(12);
    expect(groups.mine?.items[0]).toMatchObject({ checks: "fail", review: "approved" });
  });

  test("a conflict is said once it lasts (Codeberg may still be checking), and never for a draft", async () => {
    answer(mine);
    const unmergeable = new Set<string>();
    const conflicts = async () => (await load(["mine"], unmergeable)).groups.mine?.items.map((item) => item.conflicts);
    expect(await conflicts()).toEqual([undefined, undefined]);
    expect(await conflicts()).toEqual([true, undefined]);
    // One failed request doesn't forget it.
    answer({ "/pulls/1": () => new Response("{}", { status: 502 }), ...mine });
    await conflicts();
    answer(mine);
    expect(await conflicts()).toEqual([true, undefined]);
    answer({ ...mine, "/pulls/": () => Response.json({ mergeable: true, head: { sha } }) });
    expect(await conflicts()).toEqual([undefined, undefined]);
    expect(unmergeable.size).toBe(0);
  });

  test("a pull request that can't be read keeps the rest, and is said", async () => {
    answer({ "/pulls/1": () => new Response("{}", { status: 403 }), ...mine });
    const { groups, failed } = await load(["mine"]);
    expect(failed).toEqual(["state"]);
    expect(groups.mine?.items.map(({ checks }) => checks)).toEqual([undefined, "fail"]);
  });

  test("out of time is a failed update, not pull requests without a state", async () => {
    const out = new AbortController();
    answer({
      ...mine,
      "/status": () => {
        out.abort();
        throw out.signal.reason;
      },
    });
    await expect(load(["mine"], new Set(), out.signal)).rejects.toThrow();
  });

  test("merged ones are counted past the first page, closed ones aren't", async () => {
    const merged_at = "2026-12-18T10:00:00Z";
    answer({
      "state=closed": (url) =>
        page(url, 120, (i) => found({ number: i, pull_request: { merged_at: i < 60 ? null : merged_at } })),
    });
    const { merged } = (await load(["merged"])).groups;
    expect(merged?.total).toBe(60);
    expect(merged?.items.length).toBe(PER_GROUP);
  });

  test("merged ones that take too long don't hold back the rest", async () => {
    answer({
      "state=closed": (_, signal) =>
        new Promise((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason))),
      "review_requested=true": () => Response.json([found({ user: { login: "ana" } })]),
    });
    const signal = new AbortController().signal;
    const { groups, failed } = await loadCodeberg("t", ["review", "merged"], SINCE, new Set(), signal, 20);
    expect(groups.review?.total).toBe(1);
    expect(failed).toEqual(["merged"]);
  });

  test("the newest review counts, also on a second page", async () => {
    const review = (i: number) => ({ state: i === 9 ? "REQUEST_CHANGES" : i === 53 ? "APPROVED" : "COMMENT" });
    answer({
      ...mine,
      "/reviews": (url) => page(url, 55, (i) => ({ ...review(i), user: { login: "ana" } })),
    });
    expect((await load(["mine"])).groups.mine?.items[0]?.review).toBe("approved");
  });

  test("a refused token is told apart", async () => {
    answer({ search: () => Response.json({ message: "token is required" }, { status: 401 }) });
    await expect(load(["mine"])).rejects.toBeInstanceOf(RefusedToken);
  });
});
