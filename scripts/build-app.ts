// `bun run app`: builds app/macos/Myolica.app, the native window for the dashboard (app/macos/main.swift).
// Needs the Swift compiler of Apple's Command Line Tools. The app is self-contained: the server compiled into one
// program (Bun included) and the prebuilt page, so it runs without Bun or this folder. Rebuild it to ship changes.

import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

if (process.platform !== "darwin") {
  console.error("Myolica.app is for macOS; elsewhere run `bun run start` and open the page in a browser.");
  process.exit(1);
}

const ROOT = join(import.meta.dir, "..");
const APP = join(ROOT, "app/macos/Myolica.app");
const CONTENTS = join(APP, "Contents");
/** The oldest macOS the app runs on (WebKit and AppKit APIs it uses). */
const MIN_MACOS = "14.0";
/** The app's version, shown in Finder and About: package.json's, or MYOLICA_VERSION for a test build (the release
 * workflow sets it from an rc tag, e.g. 1.0.0-rc.1, so a test needs no version commit). */
const { version: packageVersion } = (await Bun.file(join(ROOT, "package.json")).json()) as { version: string };
const version = process.env.MYOLICA_VERSION || packageVersion;

/** Runs a command (from the project folder, or `cwd`), stopping the build with its output if it fails. */
async function run(cmd: string[], cwd = ROOT) {
  const proc = Bun.spawn(cmd, { cwd, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) {
    console.error(`${cmd[0]} failed:\n${out}${err}`);
    process.exit(1);
  }
}

await rm(APP, { recursive: true, force: true });
await mkdir(join(CONTENTS, "MacOS"), { recursive: true });
await mkdir(join(CONTENTS, "Resources"), { recursive: true });

// An explicit target: without one, swiftc targets the computer's own macOS and can get it wrong (it picked
// macOS 28 on macOS 27, and the app then refused to open from Finder).
const target = `${process.arch === "x64" ? "x86_64" : "arm64"}-apple-macos${MIN_MACOS}`;
await run([
  "swiftc",
  "-O",
  "-swift-version",
  "5",
  "-target",
  target,
  "-o",
  join(CONTENTS, "MacOS/Myolica"),
  join(ROOT, "app/macos/main.swift"),
]);

// The page, and the server as one program. Production is fixed at compile time, so the development-only page
// bundler (an import in src/server/index.ts) is left out. Executables go in MacOS/, where signing expects them.
// The compile runs in a temporary folder: Bun 1.4 leaves a copy of itself (.*.bun-build, ~90 MB) where it runs.
await run([process.execPath, "run", "build"]);
await cp(join(ROOT, "dist"), join(CONTENTS, "Resources/page"), { recursive: true });
const compiling = await mkdtemp(join(tmpdir(), "myolica-compile-"));
await run(
  [
    process.execPath,
    "build",
    join(ROOT, "src/server/index.ts"),
    "--compile",
    "--minify",
    "--define",
    'process.env.NODE_ENV="production"',
    "--define",
    `process.env.MYOLICA_VERSION=${JSON.stringify(version)}`,
    "--outfile",
    join(CONTENTS, "MacOS/myolica-server"),
  ],
  compiling,
);
await rm(compiling, { recursive: true, force: true });

// The icon: the logo with the transparent margin macOS icons have (artwork 824 of 1024 px), rendered by AppKit.
const work = await mkdtemp(join(tmpdir(), "myolica-icon-"));
const logo = await Bun.file(join(ROOT, "src/web/logo.svg")).text();
const margin = (64 * 1024) / 824;
await Bun.write(
  join(work, "icon.svg"),
  logo.replace('viewBox="0 0 64 64"', `viewBox="${(64 - margin) / 2} ${(64 - margin) / 2} ${margin} ${margin}"`),
);
await run(["swift", join(ROOT, "app/macos/render-icon.swift"), join(work, "icon.svg"), join(work, "icon.svg.png")]);
const iconset = join(work, "Myolica.iconset");
await mkdir(iconset);
for (const size of [16, 32, 128, 256, 512]) {
  await run([
    "sips",
    "-z",
    `${size}`,
    `${size}`,
    join(work, "icon.svg.png"),
    "--out",
    join(iconset, `icon_${size}x${size}.png`),
  ]);
  await run([
    "sips",
    "-z",
    `${size * 2}`,
    `${size * 2}`,
    join(work, "icon.svg.png"),
    "--out",
    join(iconset, `icon_${size}x${size}@2x.png`),
  ]);
}
await run(["iconutil", "-c", "icns", iconset, "-o", join(CONTENTS, "Resources/Myolica.icns")]);
await rm(work, { recursive: true, force: true });

await Bun.write(
  join(CONTENTS, "Info.plist"),
  `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Myolica</string>
  <!-- Where macOS files the app's window size and storage: a domain the owner controls (their GitHub Pages
       address), reversed. Never change it after a release, or every user's app starts over. -->
  <key>CFBundleIdentifier</key><string>io.github.alessandrocaula.myolica</string>
  <key>CFBundleExecutable</key><string>Myolica</string>
  <key>CFBundleIconFile</key><string>Myolica</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>${version}</string>
  <!-- The build number must be plain numbers: a test version's suffix (-rc.2) stays out of it. -->
  <key>CFBundleVersion</key><string>${version.split("-")[0]}</string>
  <key>LSMinimumSystemVersion</key><string>${MIN_MACOS}</string>
  <key>NSHighResolutionCapable</key><true/>
  <!-- The dashboard is plain http on this computer. -->
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
  <key>MyolicaPort</key><integer>7777</integer>
</dict>
</plist>
`,
);

// Ad-hoc signature: Apple silicon only runs signed code. It isn't Apple's (no developer account), so a downloaded
// copy needs Open Anyway once (README); one built on the Mac that runs it opens directly.
await run(["codesign", "--force", "--sign", "-", APP]);
console.log(`Built ${APP.slice(ROOT.length + 1)}`);
