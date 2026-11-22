// What the settings list, read the same way by the server (what to check) and the widget (which rows to show, at
// once, before their first check), so a site added or removed changes the panel as soon as it's saved.

import { parseNamedList } from "@myolica/sdk";
import { isService, SERVICES } from "./services";
import type { SiteMonitorSettings } from "./widget";

/**
 * The address to check: "example.com" → https://example.com/, "http://192.168.1.20:8123" as it is. Only http(s).
 * Undefined when it isn't a web address.
 */
export function siteUrl(text: string): URL | undefined {
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    return url.protocol === "http:" || url.protocol === "https:" ? url : undefined;
  } catch {
    return undefined;
  }
}

/** The sites, in order: the address as typed (it identifies the site), its URL, and the name shown. */
export const listedSites = (settings: SiteMonitorSettings) =>
  parseNamedList(settings.sites).map(({ name, value }) => {
    const url = siteUrl(value);
    return { address: value, url, name: name ?? url?.host ?? value };
  });

/** The listed services and the status pages typed in, in order, checked alike: the name shown and the page. */
export const listedServices = (settings: SiteMonitorSettings) => [
  ...parseNamedList(settings.services)
    .map((item) => item.value)
    .filter(isService)
    .map((name) => ({ name, address: SERVICES[name] as string })),
  ...parseNamedList(settings.statusPages).map(({ name, value }) => ({ name: name ?? value, address: value })),
];
