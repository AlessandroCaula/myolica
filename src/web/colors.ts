// Colour arithmetic for themes, on "#rrggbb" colours: how readable one is on another (WCAG 2 contrast).

/** Relative luminance: 0 for black, 1 for white. */
function luminance(hex: string): number {
  const channel = (start: number) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** From 1 (the same colour) to 21 (black on white). Text needs 4.5 to read easily. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

/**
 * A colour code typed by hand ("#1E1A2B", "1e1a2b") or written short ("#fff", as the built page's styles have
 * them) as "#1e1a2b" / "#ffffff"; undefined when it isn't one.
 */
export function parseHex(text: string): string | undefined {
  const digits = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(text.trim())?.[1];
  if (!digits) return undefined;
  const full = digits.length === 3 ? [...digits].map((digit) => digit + digit).join("") : digits;
  return `#${full.toLowerCase()}`;
}

/** Whether a background is dark: white text would read better on it than black. */
export const isDark = (hex: string) => contrast(hex, "#ffffff") > contrast(hex, "#000000");
