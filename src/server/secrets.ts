// API keys entered in Settings → API keys. Kept in their own file next to the layout (never in the layout, so
// exporting or sharing a layout can't leak one), readable only by this user, and never sent to the page or logged:
// the page only learns whether a key is set and whether its service refused it (`status`). A key in `.env` wins.

import { existsSync } from "node:fs";
import { chmod, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { isKeyValue } from "../shared/keys";
import type { KeyStatus } from "../shared/protocol";

/** Owner read/write only. */
const PRIVATE = 0o600;

export class Secrets {
  private saved: Record<string, string> = {};
  /** Keys their service refused, until one works or is changed (in memory: a restart tries again). */
  private refused = new Set<string>();
  /** Saves run one after the other: each starts from the keys the previous one wrote. */
  private writing: Promise<void> = Promise.resolve();

  /** `file`: where entered keys are kept, e.g. next to the layout file. */
  constructor(private readonly file: string) {}

  /** The keys file next to a layout file. */
  static besideLayout(layoutFile: string): Secrets {
    return new Secrets(join(dirname(layoutFile), "secrets.json"));
  }

  /** Reads the saved keys. A missing file is no keys; an unreadable one is reported (without its content) and ignored. */
  async load(): Promise<void> {
    if (!existsSync(this.file)) return;
    try {
      const raw: unknown = await Bun.file(this.file).json();
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("not an object");
      this.saved = Object.fromEntries(Object.entries(raw).filter(([, value]) => isKeyValue(value))) as Record<
        string,
        string
      >;
      await chmod(this.file, PRIVATE); // in case it was created or copied with wider permissions
    } catch (err) {
      console.error(
        `API keys file ignored (${this.file}): ${err instanceof SyntaxError ? "not valid JSON" : "unreadable"}`,
      );
    }
  }

  /** The key by name: `.env` first, then the saved ones. */
  get(name: string): string | undefined {
    return process.env[name] || this.saved[name];
  }

  status(name: string): KeyStatus {
    const set = process.env[name] ? "env" : this.saved[name] ? "saved" : "missing";
    return { set, refused: set !== "missing" && this.refused.has(name) };
  }

  /** What a widget learned from the key's service (see `reportKey` in the SDK). */
  report(name: string, accepted: boolean) {
    if (accepted) this.refused.delete(name);
    else this.refused.add(name);
  }

  /** Saves a key, or removes it (`null`), after any save already under way. */
  set(name: string, value: string | null): Promise<void> {
    const done = this.writing.then(() => this.write(name, value));
    this.writing = done.catch(() => {}); // a failed save mustn't block the next ones
    return done;
  }

  /** Written to a temporary file first, so a crash never leaves half a file. */
  private async write(name: string, value: string | null) {
    const next = { ...this.saved };
    if (value === null) delete next[name];
    else next[name] = value;
    const temporary = `${this.file}.tmp`;
    await writeFile(temporary, `${JSON.stringify(next, null, 2)}\n`, { mode: PRIVATE });
    await chmod(temporary, PRIVATE); // `mode` applies only when the file is new
    await rename(temporary, this.file);
    this.saved = next;
    this.refused.delete(name); // a new key gets a new chance
  }
}
