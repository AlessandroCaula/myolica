// Widgets look alike because they share one design scale (src/sdk/styles.css): text sizes from the type scale, and
// gaps, margins and paddings from the spacing scale. This catches a value typed outside them. A big number that grows
// with the panel does it one way, `growingSize` (src/sdk/grow.ts); sizes that follow the text (em) are fine.

import { expect, test } from "bun:test";
import { growingSize } from "./grow";

/** The spacing scale, in px (described at the top of src/sdk/styles.css). */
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
  return files.flatMap((file, f) =>
    texts[f]!.split("\n").map((line, i) => ({ line, at: `${file}:${i + 1}: ${line.trim()}` })),
  );
}

type Line = Awaited<ReturnType<typeof linesOf>>[number];
const failing = (lines: Line[], bad: (line: string) => boolean) =>
  lines.filter(({ line }) => bad(line)).map(({ at }) => at);

const tsx = await linesOf("widgets/*/*.tsx", "src/sdk/*.tsx");
const sdkCss = await linesOf("src/sdk/styles.css");
// The page's own text (panel headers, messages, the tooltip) sits next to widgets, so its sizes follow the scale too.
const pageCss = await linesOf("src/web/styles.css");

test("text is sized with the type scale", () => {
  // Use className="sdk-text-sm" instead.
  expect(failing(tsx, (line) => TSX_PIXEL_SIZE.test(line))).toEqual([]);
  expect(failing([...sdkCss, ...pageCss], (line) => CSS_PIXEL_SIZE.test(line))).toEqual([]);
});

/** A size computed from the panel's size (`min(30cqh, 20cqw)`, `clamp(…cqh…)`), typed by hand. */
const PANEL_SIZE = /\b(min|max|clamp)\([^"'`]*cq[hw]/;
/** A font size in panel units not given by growingSize (`fontSize: "30cqh"`). */
const PANEL_FONT_SIZE = /fontSize: (?!growingSize\()[^,}]*cq[hw]/;
/** In CSS, the form growingSize returns: `max(var(--text-xl), min(34cqh, 20cqw))`. */
const CSS_GROWING = /^\s*font-size: max\(var\(--text-[a-z0-9]+\), min\([\d.]+cqh, [\d.]+cqw\)\);/;
/** Sizes from the panel that aren't a big number growing, and why. */
const NOT_GROWING: { file: string; line?: string }[] = [
  { file: "widgets/clock/widget.tsx" }, // the time is the whole panel: all its text fits the panel
  { file: "widgets/calendar/widget.tsx" }, // the month is the whole panel, the same way
  { file: "src/sdk/quotes.tsx" }, // QuoteRow fits all its items side by side, so it has no floor
  { file: "widgets/music-charts/widget.tsx", line: "<Cover" }, // a picture's size, not text
];
const allowed = (at: string) =>
  NOT_GROWING.some((rule) => at.startsWith(`${rule.file}:`) && (rule.line === undefined || at.includes(rule.line)));

test("a size that grows with the panel uses growingSize", () => {
  // fontSize: growingSize("lg", 30, 20) instead of "min(30cqh, 20cqw)".
  expect(
    failing(tsx, (line) => PANEL_SIZE.test(line) || PANEL_FONT_SIZE.test(line)).filter((at) => !allowed(at)),
  ).toEqual([]);
  expect(failing(sdkCss, (line) => /font-size:.*cq[hw]/.test(line) && !CSS_GROWING.test(line))).toEqual([]);
  // The CSS form is the helper's: they stay one formula.
  expect(`font-size: ${growingSize("xl", 34, 20)};`).toMatch(CSS_GROWING);
  expect(growingSize("lg", 26, 140 / 6)).toBe("max(var(--text-lg), min(26cqh, 23.33cqw))");
});

test("gaps, margins and paddings use the spacing scale", () => {
  expect(failing(tsx, (line) => [...line.matchAll(TSX_SPACE)].some(([, , value]) => offScale(value!)))).toEqual([]);
  expect(failing(sdkCss, (line) => offScale(CSS_SPACE.exec(line)?.[2] ?? ""))).toEqual([]);
});
