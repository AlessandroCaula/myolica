// Starts the real server for a test, on a layout file of its own in a temporary folder.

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
  // Without the developer's API keys (from their .env): run in the temporary folder, where there's no .env, and
  // drop the ones this process already loaded, so tests don't depend on whose computer they run on.
  const env: Record<string, string | undefined> = { ...process.env, MYOLICA_CONFIG: file, PORT: "0" };
  for (const key of declaredKeys(widgets)) delete env[key.name];
  // PORT=0: any free port; the server prints which.
  const server = Bun.spawn(["bun", join(import.meta.dir, "index.ts")], {
    cwd: dir,
    env,
    stdout: "pipe",
    stderr: "ignore",
  });
  const reader = (server.stdout as ReadableStream<Uint8Array>).getReader();
  let output = "";
  let started: RegExpExecArray | null;
  while (!(started = /running at (\S+)/.exec(output))) {
    const { value, done } = await reader.read();
    if (done) throw new Error(`The server didn't start: ${output}`);
    output += new TextDecoder().decode(value);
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
