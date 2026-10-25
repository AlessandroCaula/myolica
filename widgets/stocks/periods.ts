// The periods the chart can cover, as Yahoo's chart endpoint names them. Used by the settings (the names) and
// the server (the range and the step between prices, picked so a chart has tens of points, not thousands).

export const PERIODS = {
  Today: { range: "1d", interval: "15m", short: "" },
  "5 days": { range: "5d", interval: "1h", short: "5d" },
  "1 month": { range: "1mo", interval: "1d", short: "1m" },
  "6 months": { range: "6mo", interval: "1d", short: "6m" },
  "Year to date": { range: "ytd", interval: "1d", short: "YTD" },
  "1 year": { range: "1y", interval: "1d", short: "1y" },
  "5 years": { range: "5y", interval: "1wk", short: "5y" },
  Max: { range: "max", interval: "1mo", short: "max" },
} as const;

export type Period = keyof typeof PERIODS;

export const PERIOD_NAMES = Object.keys(PERIODS) as Period[];
