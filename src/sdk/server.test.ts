import { expect, test } from "bun:test";
import { rememberSearches, seededRandom } from "./server";

test("seededRandom gives the same numbers for the same seed, from 0 up to 1", () => {
  const take = (seed: number) => {
    const random = seededRandom(seed);
    return Array.from({ length: 50 }, random);
  };
  expect(take(7)).toEqual(take(7));
  expect(take(7)).not.toEqual(take(8));
  for (const n of take(7)) expect(n >= 0 && n < 1).toBe(true);
  // Any seed: 0, negative, not a whole number.
  for (const seed of [0, -3, 2.5]) {
    expect(new Set(take(seed)).size).toBeGreaterThan(1);
    for (const n of take(seed)) expect(n >= 0 && n < 1).toBe(true);
  }
});

test("rememberSearches: one caller stopping doesn't fail the others waiting on the same search", async () => {
  let calls = 0;
  // Like a real search: stops when its signal does.
  const find = rememberSearches(async (query, signal) => {
    calls++;
    await Bun.sleep(20);
    signal.throwIfAborted();
    return query.toUpperCase();
  });
  const first = new AbortController();
  const second = new AbortController();
  const a = find("Arsenal", first.signal);
  const b = find("arsenal", second.signal);
  first.abort();
  await expect(a).rejects.toThrow();
  expect(await b).toBe("ARSENAL");
  expect(calls).toBe(1);
  // Remembered: a later caller gets it without a new search.
  expect(await find("ARSENAL ", new AbortController().signal)).toBe("ARSENAL");
  expect(calls).toBe(1);
});

test("rememberSearches forgets a failed search, so the next caller tries again", async () => {
  let calls = 0;
  const find = rememberSearches(async () => {
    if (++calls === 1) throw new Error("down");
    return "ok";
  });
  await expect(find("x", new AbortController().signal)).rejects.toThrow("down");
  expect(await find("x", new AbortController().signal)).toBe("ok");
});
