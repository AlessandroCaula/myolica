// `bun run dmg`: packs app/macos/Myolica.app (built by `bun run app`) into Myolica.dmg, the release download.
// Its look is app/macos/dmg-settings.py, made by dmgbuild (a Python tool, only needed here, not in the app):
// `python3 -m pip install dmgbuild==2.0.0`, in a virtual environment.

import { rm } from "node:fs/promises";
import { join } from "node:path";

if (process.platform !== "darwin") {
  console.error("Myolica.dmg is made on macOS.");
  process.exit(1);
}

const ROOT = join(import.meta.dir, "..");
const APP = join(ROOT, "app/macos/Myolica.app");
const DMG = join(ROOT, "app/macos/Myolica.dmg");

if (!(await Bun.file(join(APP, "Contents/Info.plist")).exists())) {
  console.error("Build the app first: bun run app");
  process.exit(1);
}
if (!Bun.which("dmgbuild")) {
  console.error("dmgbuild is missing: python3 -m pip install dmgbuild==2.0.0 (in a virtual environment)");
  process.exit(1);
}

await rm(DMG, { force: true });
// The volume name is the window's title.
const proc = Bun.spawn(
  ["dmgbuild", "-s", join(ROOT, "app/macos/dmg-settings.py"), "-D", `app=${APP}`, "Myolica", DMG],
  { stdout: "inherit", stderr: "inherit" },
);
if ((await proc.exited) !== 0) process.exit(1);
// Says which app went in: a Myolica.app left from an earlier `bun run app` would be packed as it is.
const plist = await Bun.file(join(APP, "Contents/Info.plist")).text();
const version = /<key>CFBundleShortVersionString<\/key><string>([^<]+)/.exec(plist)?.[1];
console.log(`Built ${DMG.slice(ROOT.length + 1)} with Myolica ${version}`);
