import os from "node:os";
import { defineServer, type DataOf, type ServerContext } from "@myolica/sdk/server";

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
});

export default server;
export type CpuData = DataOf<typeof server>;
