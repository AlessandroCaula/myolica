// Hover text for data ("15:00 · 12.3 € cent/kWh"), shown at once by the page's one tooltip (src/web/Tooltip.tsx).
// A native `title` waits about a second and can't be styled; buttons keep `title`, as it describes them.

/** The attribute that holds the text; the page's tooltip looks for it. */
export const TIP_ATTRIBUTE = "data-tip";

/** Spread on an element: `<div {...tip("15:00 · 12.3 € cent/kWh")}>`. No text, no tooltip. */
export const tip = (text: string | undefined) => (text ? { [TIP_ATTRIBUTE]: text } : {});
