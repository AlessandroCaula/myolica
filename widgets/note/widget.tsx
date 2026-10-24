import { useEffect, useRef, useState } from "react";
import { defineSettings, defineWidget } from "@myolica/sdk";

const settings = defineSettings({
  text: { type: "string", default: "", label: "Text", multiline: true, description: "You can also type directly in the note." },
});

/** How long after the last key press the note is saved. */
const SAVE_AFTER_MS = 1_000;

export default defineWidget()({
  title: "Note",
  description: "Text you type straight into the panel. Saved for every screen.",
  // One text area: a bigger panel shows more lines, not bigger letters.
  sizes: { small: { w: 1, h: 1 }, large: { w: 2, h: 2 } },
  defaultSize: "large",
  scale: false,
  settings,

  Component({ settings, updateSettings }) {
    const [text, setText] = useState(settings.text);
    const editing = useRef(false);
    /** Typed but not saved yet. */
    const unsaved = useRef<string | undefined>(undefined);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    // Text saved elsewhere (another screen, the settings dialog) replaces ours, unless we're typing.
    useEffect(() => {
      if (!editing.current) setText(settings.text);
    }, [settings.text]);

    const flush = () => {
      clearTimeout(timer.current);
      if (unsaved.current === undefined) return;
      // A failed save keeps the text on screen; the next key press saves all of it again.
      void updateSettings({ text: unsaved.current }).catch(() => {});
      unsaved.current = undefined;
    };
    // Save what's typed so far if the panel goes away (e.g. edit mode opens) before the timer fires.
    useEffect(() => flush, []);

    return (
      <textarea
        value={text}
        placeholder="Write something…"
        spellcheck={false}
        onFocus={() => (editing.current = true)}
        onInput={(event) => {
          setText(event.currentTarget.value);
          unsaved.current = event.currentTarget.value;
          clearTimeout(timer.current);
          timer.current = setTimeout(flush, SAVE_AFTER_MS);
        }}
        onBlur={() => {
          editing.current = false;
          flush();
        }}
        style={{
          width: "100%",
          height: "100%",
          padding: 0,
          border: 0,
          outline: "none",
          resize: "none",
          background: "transparent",
          color: "var(--text)",
          font: "inherit",
          fontSize: 14,
          lineHeight: 1.45,
        }}
      />
    );
  },
});
