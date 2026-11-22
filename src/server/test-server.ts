// Starts the real server for a test, with files of its own in a temporary folder.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { declaredKeys } from "../shared/keys";
import { widgets } from "./registry";

export interface TestServer {
  /** "http://127.0.0.1:54321" */
  base: string;
  /** The layout file it uses. */
  file: string;
  stop: () => Promise<void>;
}

/** The server on a layout file holding `text` (anything, even broken JSON), on a free port. */
export async function startServer(text: string): Promise<TestServer> {
  const dir = await mkdtemp(join(tmpdir(), "myolica-test-"));
  const file = join(dir, "layout.json");
  await Bun.write(file, text);
  return start(dir, file, { MYOLICA_CONFIG: file });
}

/**
 * The server as Myolica.app runs it (app/macos/main.swift): in production, with an empty data folder of its own
 * and the page from `page`.
 */
export async function startLikeApp(page: string): Promise<TestServer> {
  const dir = await mkdtemp(join(tmpdir(), "myolica-data-"));
  return start(dir, join(dir, "dashboard.json"), { NODE_ENV: "production", MYOLICA_DATA: dir, MYOLICA_PAGE: page });
}

/** Runs the server in `dir` (removed when it stops) with `settings` added to the environment. */
async function start(dir: string, file: string, settings: Record<string, string>): Promise<TestServer> {
  // Without the developer's API keys (from their .env) or Myolica settings: run in the temporary folder, where there's
  // no .env, and drop the ones this process already has, so tests don't depend on whose computer they run on.
  const keys = new Set(declaredKeys(widgets).map((key) => key.name));
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !keys.has(name) && !name.startsWith("MYOLICA_")),
  );
  // PORT=0: any free port; the server prints which.
  const server = Bun.spawn(["bun", join(import.meta.dir, "index.ts")], {
    cwd: dir,
    env: { ...env, PORT: "0", ...settings },
    stdout: "pipe",
    stderr: "ignore",
  });
  const reader = (server.stdout as ReadableStream<Uint8Array>).getReader();
  let output = "";
  let started = /running at (\S+)/.exec(output);
  while (!started) {
    const { value, done } = await reader.read();
    if (done) throw new Error(`The server didn't start: ${output}`);
    output += new TextDecoder().decode(value);
    started = /running at (\S+)/.exec(output);
  }
  return {
    base: started[1]!.replace(/\/$/, ""),
    file,
    stop: async () => {
      server.kill();
      await rm(dir, { recursive: true, force: true });
    },
  };
}
