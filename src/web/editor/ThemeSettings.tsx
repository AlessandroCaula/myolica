// The Theme section of Settings: pick a theme, and make, edit or delete your own.

import { useEffect, useState } from "react";
import type { DashboardSettings } from "../../shared/protocol";
import {
  type BuiltInTheme,
  CUSTOM_COLORS,
  type CustomColor,
  type CustomColors,
  type CustomTheme,
  type CustomThemeId,
  DEFAULT_THEME,
  MAX_THEME_NAME,
  THEMES,
} from "../../shared/themes";
import { contrast, parseHex } from "../colors";
import { previewColors, shownColors } from "../theme";
import { Select } from "./Select";
import { SettingRow } from "./SettingRows";
import { useCommit } from "./useCommit";

const THEME_LABELS: Record<BuiltInTheme, string> = {
  dark: "Dark",
  light: "Light",
  sand: "Sand",
  clay: "Clay",
  night: "Night",
  dusk: "Dusk",
  espresso: "Espresso",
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

/** A theme's name, saved when the field is left (an empty name is ignored). */
function NameField(props: { name: string; onChange: (name: string) => void }) {
  const ref = useCommit((input) => {
    const name = input.value.trim();
    if (name) props.onChange(name);
  });
  return <input ref={ref} type="text" defaultValue={props.name} maxLength={MAX_THEME_NAME} />;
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
  // The editor (name, colours) of the user's theme shown: opened with Edit or a new theme, closed with Close.
  const [editing, setEditing] = useState(false);

  const changeCustom = (patch: Partial<Omit<CustomTheme, "id">>) =>
    custom && onChange({ themes: themes.map((own) => (own === custom ? { ...custom, ...patch } : own)) });
  // A new theme starts as a copy of the one on screen, built-in or the user's.
  const addTheme = () => {
    const added = { ...newTheme(themes), colors: shownColors() };
    onChange({ themes: [...themes, added], theme: added.id });
    setEditing(true);
  };
  const deleteTheme = () =>
    custom && onChange({ themes: themes.filter((own) => own !== custom), theme: DEFAULT_THEME });

  // Headings only once there are the user's own themes to tell apart.
  const group = (name: string) => (themes.length > 0 ? name : undefined);
  const choices = [
    ...THEMES.map((id) => ({ value: id, label: THEME_LABELS[id], group: group("Themes") })),
    ...themes.map((own) => ({ value: own.id, label: own.name, group: group("Your themes") })),
  ];

  return (
    <>
      <SettingRow label="Theme" help={'"Follow system" switches between Light and Dark with the system\'s appearance.'}>
        {() => (
          <Select
            label="Theme"
            bare
            value={theme}
            choices={choices}
            onChange={(value) =>
              onChange({ theme: [...THEMES, ...themes.map((own) => own.id)].find((id) => id === value) })
            }
          />
        )}
      </SettingRow>
      <SettingRow
        label="Your themes"
        help={
          custom
            ? `"${custom.name}" is yours: change its name and colours, or delete it.`
            : "Make your own, starting from the theme shown now."
        }
        below={
          custom &&
          editing && (
            <>
              {/* biome-ignore lint/a11y/noLabelWithoutControl: NameField renders the input, inside this label */}
              <label>
                Name
                {/* A new key per theme: the field starts again from the chosen theme's name. */}
                <NameField key={custom.id} name={custom.name} onChange={(name) => changeCustom({ name })} />
              </label>
              <div className="edit-field">
                <span>Colours</span>
                <small className="edit-help">Drag a colour to preview it on the dashboard; letting go saves it.</small>
                <div className="edit-colors">
                  {CUSTOM_COLORS.map((name) => (
                    <ColorField
                      key={name}
                      name={name}
                      colors={custom.colors}
                      onChange={(colors) => changeCustom({ colors })}
                    />
                  ))}
                </div>
              </div>
            </>
          )
        }
      >
        {() => (
          <div className="edit-actions">
            {custom && (
              <>
                {/* Changes are saved as they're made: Close only folds the editor away. */}
                <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}>
                  {editing ? "Close" : "Edit"}
                </button>
                <button type="button" onClick={deleteTheme}>
                  Delete
                </button>
              </>
            )}
            <button type="button" onClick={addTheme} title="A copy of the theme shown now">
              + New theme
            </button>
          </div>
        )}
      </SettingRow>
    </>
  );
}
