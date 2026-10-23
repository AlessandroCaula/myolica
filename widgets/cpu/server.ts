import os from "node:os";
import { defineServer, type DataOf, type ServerContext } from "@myolica/sdk/server";
import type { CpuSettings } from "./widget";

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
  interval: "2s",
  initialState: (): State => ({ history: [] }),

  fetch({ state, settings }: ServerContext<CpuSettings, State>) {
    const current = readTimes();
    const previous = state.previous ?? current.map(() => ({ busy: 0, total: 0 }));
    state.previous = current;

    const perCore = current.map((t, i) => {
      const total = t.total - previous[i]!.total;
      return total > 0 ? round((t.busy - previous[i]!.busy) / total) : 0;
    });
    const usage = round(perCore.reduce((a, b) => a + b, 0) / perCore.length);

    state.history.push(usage);
    if (state.history.length > HISTORY) state.history.shift();

    const [load1, load5, load15] = os.loadavg().map((n) => Math.round(n * 100) / 100);
    return {
      usage,
      history: [...state.history],
      perCore: settings.showCores ? perCore : undefined,
      load: [load1!, load5!, load15!] as const,
      cores: perCore.length,
    };
  },
});

export default server;
export type CpuData = DataOf<typeof server>;
