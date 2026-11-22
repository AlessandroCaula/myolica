import { type DataOf, defineServer, loadEach, type ServerContext } from "@myolica/sdk/server";
import { checkService, checkSite } from "./check";
import { record, type Track } from "./history";
import { listedServices, listedSites } from "./listed";
import type { SiteMonitorSettings } from "./widget";

/** Each site's recent checks, by address. */
type State = Map<string, Track>;

const server = defineServer({
  interval: "1m",
  // A check is one small request per site; faster than this only adds load on the sites.
  minInterval: "30s",
  initialState: (): State => new Map(),

  async fetch({ settings, state, signal }: ServerContext<SiteMonitorSettings, State>) {
    const sites = listedSites(settings);
    const services = listedServices(settings);
    if (sites.length === 0 && services.length === 0) throw new Error("No sites or services set");

    // Sites and services all at once: a slow one never holds up the others. A status page that can't be read is
    // listed as failed; even all of them failing (offline) leaves the sites shown, unlike loadEach's own throw.
    const [checks, statuses] = await Promise.all([
      Promise.all(
        sites.map(({ url }) => (url ? checkSite(url, signal) : { up: false as const, reason: "Not a web address" })),
      ),
      loadEach(
        services,
        ({ name, address }) => checkService(name, address, signal),
        ({ address }) => address,
      ).catch(() => ({
        loaded: [],
        failed: services.map(({ address }) => address),
      })),
    ]);

    // Only the sites still in the settings keep a history.
    const now = Date.now();
    const previous = new Map(state);
    state.clear();
    return {
      // Sites and services by address: the widget takes the names from the settings, so a rename shows at once.
      sites: sites.map(({ address }, i) => {
        const check = checks[i]!;
        const track = record(previous.get(address), check.up ? check.ms : null, now);
        state.set(address, track);
        return { address, ...check, ...track };
      }),
      services: statuses.loaded.map(({ item, result }) => ({ address: item.address, ...result })),
      // The addresses of the status pages that couldn't be read.
      failed: statuses.failed,
    };
  },
});

export default server;
export type SiteMonitorData = DataOf<typeof server>;
