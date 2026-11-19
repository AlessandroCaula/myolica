import { expect, test } from "bun:test";
import { seededRandom } from "./server";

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
