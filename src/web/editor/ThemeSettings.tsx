// The Theme section of Settings: pick a theme, and make, edit or delete your own.

import { useEffect, useRef } from "react";
import type { DashboardSettings } from "../../shared/protocol";
import {
  CUSTOM_COLORS,
  DEFAULT_THEME,
  MAX_THEME_NAME,
  THEMES,
  type BuiltInTheme,
  type CustomColor,
  type CustomColors,
  type CustomTheme,
  type CustomThemeId,
} from "../../shared/themes";
import { contrast, parseHex } from "../colors";
import { previewColors, shownColors } from "../theme";
import { Select } from "./Select";

const THEME_LABELS: Record<BuiltInTheme, string> = {
  dark: "Dark",
  light: "Light",
  sand: "Sand",
  clay: "Clay",
  night: "Night",
  dusk: "Dusk",
  espresso: "Espresso",
  "gipapi-lite": "Gipapi lite",
  "gipapi-dark": "Gipapi dark",
  system: "Follow system",
};

const COLOR_LABELS: Record<CustomColor, string> = {
  bg: "Background",
  panel: "Panels",
  text: "Text",
  info: "Info",
  ok: "Good",
  warn: "Warning",
  crit: "Bad",
  accent: "Highlight",
};

/** Colours used for text on the panels: they get a warning when they're hard to read there. */
const TEXT_COLORS: readonly CustomColor[] = ["text", "info", "ok", "warn", "crit", "accent"];
const READABLE = 4.5;

/** The next free id ("custom-3") and name ("My theme 2") for a new theme. */
function newTheme(themes: readonly CustomTheme[]): Omit<CustomTheme, "colors"> {
  const numbers = themes.map((theme) => Number(theme.id.slice("custom-".length)));
  const id: CustomThemeId = `custom-${Math.max(0, ...numbers) + 1}`;
  let name = "My theme";
  for (let n = 2; themes.some((theme) => theme.name === name); n++) name = `My theme ${n}`;
  return { id, name };
}

/**
 * Calls `onCommit` with the input on its native "change": a colour picked, or a text field left (or Enter). Not per
 * key press or colour dragged, so the layout file isn't rewritten each time. (preact/compat, like React, turns
 * `onChange` into "input" events, so it can't be used for this.)
 */
function useCommit(onCommit: (input: HTMLInputElement) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const latest = useRef(onCommit);
  latest.current = onCommit;
  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    const commit = () => latest.current(input);
    input.addEventListener("change", commit);
    return () => input.removeEventListener("change", commit);
  }, []);
  return ref;
}

/** A theme's name, saved when the field is left (an empty name is ignored). */
function NameField(props: { name: string; onChange: (name: string) => void }) {
  const ref = useCommit((input) => {
    const name = input.value.trim();
    if (name) props.onChange(name);
  });
  return (
    <label>
      Name
      <input ref={ref} type="text" defaultValue={props.name} maxLength={MAX_THEME_NAME} />
    </label>
  );
}

/**
 * One colour of a theme: its swatch (dragging previews it on the dashboard, letting go saves it) and its code, to
 * type or paste one. Not a <label>: only the swatch opens the colour picker, not a click on the name.
 */
function ColorField(props: { name: CustomColor; colors: CustomColors; onChange: (colors: CustomColors) => void }) {
  const { name, colors } = props;
  const label = COLOR_LABELS[name];
  const change = (color: string) => props.onChange({ ...colors, [name]: color });
  const swatch = useCommit((input) => change(input.value));
  const code = useCommit((input) => {
    const color = parseHex(input.value);
    if (color) change(color);
    else input.value = colors[name]; // not a colour code: back to the saved one
  });
  // The code follows the saved colour (e.g. one picked with the swatch).
  useEffect(() => {
    if (code.current) code.current.value = colors[name];
  }, [colors[name]]);
  const hardToRead = TEXT_COLORS.includes(name) && contrast(colors[name], colors.panel) < READABLE;
  return (
    <div className="edit-color">
      <input
        ref={swatch}
        type="color"
        aria-label={label}
        value={colors[name]}
        onInput={(event) => previewColors({ ...colors, [name]: event.currentTarget.value })}
      />
      <input
        ref={code}
        type="text"
        className="edit-hex"
        aria-label={`${label} colour code`}
        defaultValue={colors[name]}
        maxLength={7}
        spellcheck={false}
      />
      <span aria-hidden="true">{label}</span>
      {hardToRead && <span className="edit-warn">hard to read</span>}
    </div>
  );
}

export function ThemeSettings(props: { settings: DashboardSettings; onChange: (patch: DashboardSettings) => void }) {
  const { settings, onChange } = props;
  const themes = settings.themes ?? [];
  const theme = settings.theme ?? DEFAULT_THEME;
  const custom = themes.find((own) => own.id === theme);

  const changeCustom = (patch: Partial<Omit<CustomTheme, "id">>) =>
    custom && onChange({ themes: themes.map((own) => (own === custom ? { ...custom, ...patch } : own)) });
  // A new theme starts as a copy of the one on screen, built-in or the user's.
  const addTheme = () => {
    const added = { ...newTheme(themes), colors: shownColors() };
    onChange({ themes: [...themes, added], theme: added.id });
  };
  const deleteTheme = () => custom && onChange({ themes: themes.filter((own) => own !== custom), theme: DEFAULT_THEME });

  // Headings only once there are the user's own themes to tell apart.
  const group = (name: string) => (themes.length > 0 ? name : undefined);
  const choices = [
    ...THEMES.map((id) => ({ value: id, label: THEME_LABELS[id], group: group("Themes") })),
    ...themes.map((own) => ({ value: own.id, label: own.name, group: group("Your themes") })),
  ];

  return (
    <>
      <Select
        label="Theme"
        help={<small className="edit-help">"Follow system" switches between Light and Dark with the system's appearance.</small>}
        value={theme}
        choices={choices}
        onChange={(value) => onChange({ theme: [...THEMES, ...themes.map((own) => own.id)].find((id) => id === value) })}
      />
      {custom && (
        <>
          {/* A new key per theme: the field starts again from the chosen theme's name. */}
          <NameField key={custom.id} name={custom.name} onChange={(name) => changeCustom({ name })} />
          <div className="edit-colors">
            {CUSTOM_COLORS.map((name) => (
              <ColorField key={name} name={name} colors={custom.colors} onChange={(colors) => changeCustom({ colors })} />
            ))}
          </div>
        </>
      )}
      <div className="edit-actions">
        <button type="button" onClick={addTheme} title="A copy of the theme shown now">
          + New theme
        </button>
        {custom && (
          <button type="button" onClick={deleteTheme}>
            Delete theme
          </button>
        )}
      </div>
    </>
  );
}
