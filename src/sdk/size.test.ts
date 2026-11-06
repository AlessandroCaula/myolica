import { describe, expect, test } from "bun:test";
import { layoutFor, SIZES, zoomFor } from "./size";

describe("layoutFor", () => {
  test("picks the largest layout that fits both ways", () => {
    expect(layoutFor(SIZES.compact, { w: 1, h: 1 })).toBe("small");
    expect(layoutFor(SIZES.compact, { w: 3, h: 1 })).toBe("medium");
    expect(layoutFor(SIZES.compact, { w: 2, h: 2 })).toBe("large");
    expect(layoutFor(SIZES.compact, { w: 5, h: 4 })).toBe("large");
  });

  test("a narrow panel gets the tall layout, not the wide one", () => {
    expect(layoutFor(SIZES.compactTall, { w: 1, h: 3 })).toBe("tall");
  });

  test("a one-row panel from 3 cells gets the wide layout, a taller one the large", () => {
    expect(layoutFor(SIZES.compactTallWide, { w: 4, h: 1 })).toBe("wide");
    expect(layoutFor(SIZES.compactTallWide, { w: 2, h: 1 })).toBe("medium");
    expect(layoutFor(SIZES.compactTallWide, { w: 1, h: 4 })).toBe("tall");
    expect(layoutFor(SIZES.compactTallWide, { w: 3, h: 2 })).toBe("large");
  });

  test("with items side by side, a 3×1 keeps the 2×1 and the wide layout starts at 4×1", () => {
    expect(layoutFor(SIZES.compactTallRow, { w: 3, h: 1 })).toBe("medium");
    expect(layoutFor(SIZES.compactTallRow, { w: 4, h: 1 })).toBe("wide");
    expect(layoutFor(SIZES.compactTallRow, { w: 4, h: 2 })).toBe("large");
  });

  test("on equal area, the layout declared later wins", () => {
    expect(layoutFor(SIZES.compactTall, { w: 2, h: 2 })).toBe("large");
  });

  test("is undefined below the smallest layout", () => {
    expect(layoutFor({ medium: { w: 2, h: 1 } }, { w: 1, h: 1 })).toBeUndefined();
  });
});

describe("zoomFor", () => {
  test("enlarges as much as fits both ways", () => {
    expect(zoomFor({ w: 2, h: 2 }, { w: 3, h: 3 })).toBe(1.5);
    expect(zoomFor({ w: 2, h: 2 }, { w: 4, h: 2 })).toBe(1);
  });
});
