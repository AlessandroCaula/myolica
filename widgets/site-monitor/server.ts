import { defineServer, loadEach, parseNamedList, type DataOf, type ServerContext } from "@myolica/sdk/server";
import { checkService, checkSite, siteUrl } from "./check";
import { record, type Track } from "./history";
import { isService, SERVICES } from "./services";
import type { SiteMonitorSettings } from "./widget";

/** Each site's recent checks, by address. */
type State = Map<string, Track>;

const server = defineServer({
  interval: "1m",
  // A check is one small request per site; faster than this only adds load on the sites.
  minInterval: "30s",
  initialState: (): State => new Map(),

  async fetch({ settings, state, signal }: ServerContext<SiteMonitorSettings, State>) {
    const sites = parseNamedList(settings.sites).map(({ name, value }) => ({ name, value, url: siteUrl(value) }));
    // The listed services and the status pages typed in, checked alike.
    const services = [
      ...parseNamedList(settings.services)
        .map((item) => item.value)
        .filter(isService)
        .map((name) => ({ name, address: SERVICES[name] })),
      ...parseNamedList(settings.statusPages).map(({ name, value }) => ({ name: name ?? value, address: value })),
    ];
    if (sites.length === 0 && services.length === 0) throw new Error("No sites or services set");

    // Sites and services all at once: a slow one never holds up the others. A status page that can't be read is
    // listed as failed; even all of them failing (offline) leaves the sites shown, unlike loadEach's own throw.
    const [checks, statuses] = await Promise.all([
      Promise.all(sites.map(({ url }) => (url ? checkSite(url, signal) : { up: false as const, reason: "Not a web address" }))),
      loadEach(services, ({ name, address }) => checkService(name, address, signal), ({ name }) => name).catch(() => ({
        loaded: [],
        failed: services.map(({ name }) => name),
      })),
    ]);

    // Only the sites still in the settings keep a history.
    const now = Date.now();
    const previous = new Map(state);
    state.clear();
    return {
      sites: sites.map(({ name, value, url }, i) => {
        const check = checks[i]!;
        const track = record(previous.get(value), check.up ? check.ms : null, now);
        state.set(value, track);
        return { address: value, name: name ?? url?.host ?? value, ...check, ...track };
      }),
      services: statuses.loaded.map(({ result }) => result),
      failed: statuses.failed,
    };
  },
});

export default server;
export type SiteMonitorData = DataOf<typeof server>;
