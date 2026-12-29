import { describe, expect, test } from "bun:test";
import { type Answer, groupsOf, query, runResult, searches } from "./github";
import { combine, PER_GROUP, waiting } from "./items";

const pr = (fields: Record<string, unknown> = {}) => ({
  __typename: "PullRequest",
  title: "Fix the thing",
  url: "https://github.com/me/app/pull/7",
  number: 7,
  updatedAt: "2026-11-14T10:00:00Z",
  mergedAt: null,
  isDraft: false,
  reviewDecision: null,
  author: { login: "me" },
  repository: { nameWithOwner: "me/app" },
  headRefOid: "0123456789abcdef0123456789abcdef01234567",
  rollup: { nodes: [{ commit: { statusCheckRollup: { state: "SUCCESS" } } }] },
  ...fields,
});

describe("searches", () => {
  test("only the groups asked for, merged ones since the given day", () => {
    const found = searches(["review", "merged"], new Date("2026-11-07T12:00:00Z"));
    expect(Object.keys(found)).toEqual(["review", "merged"]);
    expect(found.review).toContain("review-requested:@me");
    expect(found.merged).toContain("merged:>=2026-11-07");
  });

  test("the query names each search after its group, with the search quoted", () => {
    const text = query({ mine: 'is:pr author:@me "x"' });
    expect(text).toContain('mine: search(type: ISSUE, first: 10, query: "is:pr author:@me \\"x\\"")');
    expect(text).toContain("viewer { login }");
  });
});

describe("groupsOf", () => {
  test("reads checks, reviews and drafts of open pull requests, newest first", () => {
    const answer: Answer = {
      data: {
        viewer: { login: "me" },
        mine: {
          issueCount: 12,
          nodes: [
            pr({ number: 1, updatedAt: "2026-11-13T10:00:00Z", reviewDecision: "CHANGES_REQUESTED" }),
            pr({
              number: 2,
              isDraft: true,
              mergeable: "CONFLICTING",
              rollup: { nodes: [{ commit: { statusCheckRollup: { state: "FAILURE" } } }] },
            }),
          ],
        },
      },
    };
    const { mine } = groupsOf(answer, ["mine"]).groups;
    expect(mine?.total).toBe(12);
    expect(mine?.items.map((item) => item.number)).toEqual([2, 1]);
    expect(mine?.items[0]).toMatchObject({ draft: true, checks: "fail", conflicts: true });
    expect(mine?.items[1]).toMatchObject({ checks: "pass", review: "changes" });
    // Your own name isn't repeated as the author.
    expect(mine?.items[0]?.author).toBeUndefined();
  });

  test("a merged one is dated when it was merged, without checks, reviews or conflicts", () => {
    const answer: Answer = {
      data: {
        merged: {
          issueCount: 1,
          nodes: [pr({ mergedAt: "2026-11-10T08:00:00Z", reviewDecision: "APPROVED", mergeable: "CONFLICTING" })],
        },
      },
    };
    const item = groupsOf(answer, ["merged"]).groups.merged?.items[0];
    expect(item?.at).toBe(Date.parse("2026-11-10T08:00:00Z"));
    expect(item?.checks).toBeUndefined();
    expect(item?.review).toBeUndefined();
    expect(item?.conflicts).toBeUndefined();
  });

  test("leaves out incomplete results and links that aren't https", () => {
    const answer: Answer = {
      data: {
        review: { issueCount: 3, nodes: [pr({ author: { login: "ana" } }), {}, pr({ url: "javascript:alert(1)" })] },
      },
    };
    const { review } = groupsOf(answer, ["review"]).groups;
    expect(review?.items).toHaveLength(1);
    expect(review?.items[0]?.author).toBe("ana");
    expect(review?.total).toBe(3);
  });
});

test("a search that failed is said, not shown as an empty group", () => {
  const { groups, failed } = groupsOf({ data: { mine: { issueCount: 0, nodes: [] }, assigned: null } }, [
    "mine",
    "assigned",
  ]);
  expect(groups.mine?.total).toBe(0);
  expect(groups.assigned).toBeUndefined();
  expect(failed).toEqual(["assigned"]);
});

test("merged ones: the most recently merged first, at most PER_GROUP of the more fetched", () => {
  const nodes = Array.from({ length: 30 }, (_, i) =>
    pr({ number: i, mergedAt: new Date(Date.UTC(2026, 10, 1, i)).toISOString() }),
  );
  const { merged } = groupsOf({ data: { merged: { issueCount: 30, nodes } } }, ["merged"]).groups;
  expect(merged?.items.map((item) => item.number)).toEqual(Array.from({ length: PER_GROUP }, (_, i) => 29 - i));
  expect(merged?.total).toBe(30);
  expect(query({ merged: "is:merged" })).toContain("first: 100");
});

describe("checks without the rollup (a fine-grained token)", () => {
  test("Actions runs: running, passed, failed; a cancelled one says nothing", () => {
    expect(runResult({ status: "in_progress" })).toBe("pending");
    expect(runResult({ status: "completed", conclusion: "success" })).toBe("pass");
    expect(runResult({ status: "completed", conclusion: "failure" })).toBe("fail");
    expect(runResult({ status: "completed", conclusion: "timed_out" })).toBe("fail");
    expect(runResult({ status: "completed", conclusion: "cancelled" })).toBeUndefined();
  });

  test("several results: any failure wins, then anything still running", () => {
    expect(combine(["pass", "fail", "pending"])).toBe("fail");
    expect(combine(["pass", "pending", undefined])).toBe("pending");
    expect(combine(["pass", undefined])).toBe("pass");
    expect(combine([undefined])).toBeUndefined();
  });

  test("a pull request's checks come from its runs and statuses when the rollup is hidden", () => {
    // What a fine-grained token gets: the rollup's commit is null (refused).
    const hidden = { rollup: { nodes: [null] } };
    const status = (state: string) => ({ statuses: { nodes: [{ commit: { status: { state } } }] } });
    const answer: Answer = {
      data: {
        mine: {
          issueCount: 3,
          nodes: [
            pr({ number: 1, ...hidden, ...status("SUCCESS"), actions: "fail" }),
            pr({ number: 2, ...hidden, ...status("PENDING") }),
            pr({ number: 3, ...hidden }),
          ],
        },
      },
    };
    const checks = groupsOf(answer, ["mine"]).groups.mine?.items.map((item) => [item.number, item.checks]);
    expect(checks).toEqual([
      [1, "fail"],
      [2, "pending"],
      [3, undefined],
    ]);
  });
});

test("waiting for you: every review request, and your pull requests that need a fix", () => {
  const item = { url: "https://github.com/a/b/pull/1", title: "t", repo: "a/b", number: 1, at: 0 };
  expect(
    waiting({
      review: { total: 4, items: [] },
      mine: {
        total: 4,
        items: [
          { ...item, checks: "fail" },
          { ...item, review: "changes" },
          { ...item, conflicts: true },
          { ...item, review: "approved" },
        ],
      },
    }),
  ).toEqual({ reviews: 4, toFix: 3 });
  expect(waiting({})).toEqual({ reviews: 0, toFix: 0 });
});
