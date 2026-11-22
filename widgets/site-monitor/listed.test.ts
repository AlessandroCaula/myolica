import { expect, test } from "bun:test";
import { listedServices, listedSites } from "./listed";
import type { SiteMonitorSettings } from "./widget";

const settings = (part: Partial<SiteMonitorSettings>): SiteMonitorSettings => ({
  sites: "",
  services: "",
  statusPages: "",
  problemsFirst: true,
  ...part,
});

test("a site is known by its address as typed, and named by its name, else its host", () => {
  const sites = listedSites(settings({ sites: "Blog: example.com; http://192.168.1.20:8123; not an address" }));
  expect(sites.map(({ address, name }) => [address, name])).toEqual([
    ["example.com", "Blog"],
    ["http://192.168.1.20:8123", "192.168.1.20:8123"],
    ["not an address", "not an address"],
  ]);
  expect(sites[2]!.url).toBeUndefined();
});

test("services from the list come first, then the status pages typed in; unknown services are left out", () => {
  const services = listedServices(
    settings({ services: "GitHub; Nope", statusPages: "My host: status.myhost.com; status.other.com" }),
  );
  expect(services).toEqual([
    { name: "GitHub", address: "www.githubstatus.com" },
    { name: "My host", address: "status.myhost.com" },
    { name: "status.other.com", address: "status.other.com" },
  ]);
});
