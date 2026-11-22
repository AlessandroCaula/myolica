// The API keys section of Settings: one row per key a widget can use, entered once and shared by every widget that
// uses it. A key goes to the server and never comes back: the page only knows whether it's set.

import { useCallback, useEffect, useState } from "react";
import { WebLink } from "../../sdk/components";
import { messageOf } from "../../shared/errors";
import { type DeclaredKey, declaredKeys } from "../../shared/keys";
import type { KeyStatus } from "../../shared/protocol";
import { loadKeyStatus, saveKey } from "../api";
import { widgets } from "../registry";
import { SettingGroup, SettingRow } from "./SettingRows";

/** Every key widgets declare (the same list the server accepts). */
export const KEYS = declaredKeys(widgets);

/** A key the status doesn't mention (the server always lists every declared one: just in case). */
export const NOT_SET: KeyStatus = { set: "missing", refused: false };

/** Each key's status, loaded when shown (undefined until it arrives), and a way to load it again after a change. */
export function useKeyStatus() {
  const [status, setStatus] = useState<Record<string, KeyStatus>>();
  const [error, setError] = useState<string>();
  const reload = useCallback(() => {
    loadKeyStatus().then(setStatus, (err: unknown) => setError(messageOf(err)));
  }, []);
  useEffect(reload, [reload]);
  return { status, error, reload };
}

export function KeySettings() {
  const { status, error, reload } = useKeyStatus();
  if (error) return <p className="edit-error">{error}</p>;
  if (!status) return null;
  return (
    <SettingGroup help="Keys that some widgets need or work better with, entered once for all of them.">
      {KEYS.map((key) => (
        <KeyRow key={key.name} spec={key} status={status[key.name] ?? NOT_SET} onChange={reload} />
      ))}
    </SettingGroup>
  );
}

/** What the row says about a key that's set, and whether that's a problem. */
function stateLine(spec: DeclaredKey, { set, refused }: KeyStatus): { text: string; problem: boolean } {
  if (set === "env") {
    return refused
      ? { text: `Set in the environment or .env, but refused by ${spec.service}: change it there`, problem: true }
      : { text: "Set in the environment or .env ✓ (change it there)", problem: false };
  }
  return refused
    ? { text: `Refused by ${spec.service}: check it or replace it`, problem: true }
    : { text: "Key saved ✓", problem: false };
}

function KeyRow({ spec, status, onChange }: { spec: DeclaredKey; status: KeyStatus; onChange: () => void }) {
  const [replacing, setReplacing] = useState(false);
  const [value, setValue] = useState("");
  // Shown in the row, next to the field it's about.
  const [problem, setProblem] = useState<string>();
  const line = stateLine(spec, status);
  const state = <span className={line.problem ? "edit-error" : "edit-key-state"}>{line.text}</span>;
  // A working saved key's short "Key saved ✓" sits beside its buttons; any other state gets its own line.
  const beside = status.set === "saved" && !line.problem;

  /** Saves (a key) or removes (null) it, then shows the server's new status. */
  const change = async (key: string | null) => {
    setProblem(undefined);
    try {
      await saveKey(spec.name, key);
      setValue("");
      setReplacing(false);
      onChange();
    } catch (err) {
      setProblem(messageOf(err));
    }
  };
  const save = () => value.trim() && void change(value.trim());
  const remove = () => {
    if (
      window.confirm(
        `Remove your ${spec.service} key? Widgets using it go back to working without it, or stop if they need it.`,
      )
    )
      void change(null);
  };

  const help = (
    <>
      {spec.purpose} Used by: {spec.usedBy.join(", ")}. <WebLink href={spec.signup}>Get a free key</WebLink>
    </>
  );
  return (
    // What the key is on the left, its field or state on the right.
    <SettingRow label={spec.service} help={help}>
      {() => (
        <div className="edit-key-control">
          {status.set !== "missing" && !beside && !replacing && state}
          {status.set === "saved" && !replacing ? (
            <div className="edit-actions">
              {beside && state}
              <button type="button" onClick={() => setReplacing(true)}>
                Replace
              </button>
              <button type="button" onClick={remove}>
                Remove
              </button>
            </div>
          ) : status.set !== "env" ? (
            <div className="edit-actions">
              <input
                type="password"
                autoComplete="off"
                aria-label={`${spec.service} key`}
                placeholder="Paste your key"
                value={value}
                onInput={(event) => setValue(event.currentTarget.value)}
                // Enter saves this key instead of submitting (and closing) the Settings form.
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  save();
                }}
              />
              <button type="button" className="edit-primary" disabled={!value.trim()} onClick={save}>
                Save
              </button>
              {replacing && (
                <button type="button" onClick={() => setReplacing(false)}>
                  Cancel
                </button>
              )}
            </div>
          ) : null}
          {problem && <small className="edit-error">{problem}</small>}
        </div>
      )}
    </SettingRow>
  );
}
