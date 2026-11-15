// Widgets look alike because they share one design scale (src/sdk/styles.css): text sizes from the type scale, and
// gaps, margins and paddings from the spacing scale. This catches a value typed outside them. Sizes that grow with
// the panel (cqh, cqw) or follow the text (em) are allowed, px bounds included (`min(36px, 8cqw)`): they're fitted
// to one layout's content.

import { expect, test } from "bun:test";

/** The spacing scale, in px (src/sdk/styles.css and CONTRIBUTING.md describe it). */
const SPACING = new Set([0, 2, 4, 6, 8, 12, 16, 24]);

/** A fixed text size: `fontSize: 12` or `fontSize: "12px"` in TSX, `font-size: 12px;` in CSS. */
const TSX_PIXEL_SIZE = /fontSize: ("\d+(\.\d+)?px"|\d)/;
const CSS_PIXEL_SIZE = /^\s*font-size: \d+(\.\d+)?px;/;

/** A spacing property and its value: `gap: 8`, `rowGap: a ? 8 : 4`, `padding: "4px 8px"`. */
const TSX_SPACE = /\b(gap|rowGap|columnGap|margin\w*|padding\w*): ("[^"]*"|[^,}]+)/g;
const CSS_SPACE = /^\s*(gap|row-gap|column-gap|margin[\w-]*|padding[\w-]*): ([^;]+);/;

/**
 * The pixel numbers in a spacing value: bare or with px, sign ignored. In `a ? 8 : "4px"` and `"0 -6px"` they're
 * 8, 4 and 0, 6; units other than px (`0.6em`, `4cqw`, `50%`) aren't pixels and are skipped.
 */
const PIXELS = /(?<![\w.-])-?\d+(\.\d+)?(?=px|[^\w.%]|$)/g;
const offScale = (value: string) => [...value.matchAll(PIXELS)].some((m) => !SPACING.has(Math.abs(parseFloat(m[0]))));

/** Every line of the files matching the patterns, read once, with its place for the failure message. */
async function linesOf(...patterns: string[]) {
  const files = (await Promise.all(patterns.map((p) => Array.fromAsync(new Bun.Glob(p).scan("."))))).flat();
  const texts = await Promise.all(files.map((file) => Bun.file(file).text()));
  return files.flatMap((file, f) => texts[f]!.split("\n").map((line, i) => ({ line, at: `${file}:${i + 1}: ${line.trim()}` })));
}

type Line = Awaited<ReturnType<typeof linesOf>>[number];
const failing = (lines: Line[], bad: (line: string) => boolean) => lines.filter(({ line }) => bad(line)).map(({ at }) => at);

const tsx = await linesOf("widgets/*/*.tsx", "src/sdk/*.tsx");
const sdkCss = await linesOf("src/sdk/styles.css");
// The page's own text (panel headers, messages, the tooltip) sits next to widgets, so its sizes follow the scale too.
const pageCss = await linesOf("src/web/styles.css");

test("text is sized with the type scale", () => {
  // Use className="sdk-text-sm" instead.
  expect(failing(tsx, (line) => TSX_PIXEL_SIZE.test(line))).toEqual([]);
  expect(failing([...sdkCss, ...pageCss], (line) => CSS_PIXEL_SIZE.test(line))).toEqual([]);
});

test("gaps, margins and paddings use the spacing scale", () => {
  expect(failing(tsx, (line) => [...line.matchAll(TSX_SPACE)].some(([, , value]) => offScale(value!)))).toEqual([]);
  expect(failing(sdkCss, (line) => offScale(CSS_SPACE.exec(line)?.[2] ?? ""))).toEqual([]);
});
