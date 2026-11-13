import { expect, test } from "bun:test";
import { contrast, parseHex } from "./colors";

test("colour codes: typed by hand, with or without #, any case", () => {
  expect(parseHex("#1E1A2B")).toBe("#1e1a2b");
  expect(parseHex(" 1e1a2b ")).toBe("#1e1a2b");
});

test("short codes, as the built page's styles write them, become full ones", () => {
  expect(parseHex("#fff")).toBe("#ffffff");
  expect(parseHex("#a1B")).toBe("#aa11bb");
});

test("anything else isn't a colour code", () => {
  for (const text of ["", "#12345", "#ggg", "red", "rgb(1, 2, 3)", "#1234567"]) expect(parseHex(text)).toBeUndefined();
});

test("contrast: from 1 (same colour) to 21 (black on white)", () => {
  expect(contrast("#ffffff", "#ffffff")).toBe(1);
  expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
});
