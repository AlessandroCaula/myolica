import os from "node:os";
import { type DataOf, defineServer, type ServerContext, seededRandom } from "@myolica/sdk/server";

const HISTORY = 60;

interface Times {
  busy: number;
  total: number;
}

interface State {
  previous?: Times[];
  history: number[];
}

/** Busy/total CPU time per core since boot. Cheap: no process spawn. */
function readTimes(): Times[] {
  return os.cpus().map(({ times }) => {
    const busy = times.user + times.nice + times.sys + times.irq;
    return { busy, total: busy + times.idle };
  });
}

const round = (n: number) => Math.round(n * 1000) / 1000;

const server = defineServer({
  interval: "5s",
  initialState: (): State => ({ history: [] }),

  async fetch({ state }: ServerContext<{}, State>) {
    // Usage is the difference between two readings. On the first run there's no earlier one (and
    // comparing with zero would give the average since boot), so take one now and measure briefly.
    if (!state.previous) {
      state.previous = readTimes();
      await Bun.sleep(500);
    }
    const previous = state.previous;
    const current = readTimes();
    state.previous = current;

    const share = (busy: number, total: number) => (total > 0 ? round(busy / total) : 0);
    const perCore = current.map((t, i) => share(t.busy - previous[i]!.busy, t.total - previous[i]!.total));
    const sum = (key: keyof Times) => current.reduce((s, t, i) => s + t[key] - previous[i]![key], 0);
    const usage = share(sum("busy"), sum("total"));

    state.history.push(usage);
    if (state.history.length > HISTORY) state.history.shift();

    const [load1, load5, load15] = os.loadavg().map((n) => Math.round(n * 100) / 100);
    return {
      usage,
      history: [...state.history],
      perCore,
      load: [load1!, load5!, load15!] as const,
      cores: current.length,
    };
  },

  // For the README's pictures: a quiet machine, busy for a moment now and then, over the last 5 minutes.
  demo: () => {
    const random = seededRandom(3);
    const busy = new Map([
      [14, 0.31],
      [15, 0.22],
      [33, 0.18],
      [48, 0.42],
      [49, 0.27],
      [50, 0.12],
    ]);
    const history = Array.from({ length: HISTORY }, (_, i) => round(0.05 + 0.06 * random() + (busy.get(i) ?? 0)));
    return {
      usage: history.at(-1)!,
      history,
      perCore: [0.21, 0.14, 0.09, 0.12, 0.05, 0.04, 0.03, 0.06, 0.02, 0.04],
      load: [2.1, 2.4, 2.3] as const,
      cores: 10,
    };
  },
});

export default server;
export type CpuData = DataOf<typeof server>;
