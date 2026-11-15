// Your location in Settings → General: the place the weather and daylight widgets use when they have none of their own.

import { timeZoneCity } from "../../sdk/settings";
import { localZone, MAX_LOCATION } from "../../shared/location";
import { SettingRow } from "./SettingRows";
import { useCommit } from "./useCommit";

export function LocationField(props: { value: string | undefined; onChange: (location: string | undefined) => void }) {
  // A new field for each saved value: it shows what was saved (trimmed), or a location changed elsewhere (an import).
  return <Field key={props.value ?? ""} {...props} />;
}

function Field(props: { value: string | undefined; onChange: (location: string | undefined) => void }) {
  const ref = useCommit((input) => props.onChange(input.value.trim() || undefined));
  // Left empty, the computer's time zone is used: its city is the placeholder.
  const zone = localZone();
  const fallback = zone && timeZoneCity(zone);
  const help = (
    <>
      For weather and daylight, unless a widget has its own place.
      <br />
      {fallback && `Empty: ${fallback}, from this computer's time zone. `}Example: "Rome, IT".
    </>
  );
  return (
    <SettingRow label="Your location" help={help}>
      {(labelId) => (
        <input
          ref={ref}
          type="text"
          aria-labelledby={labelId}
          defaultValue={props.value ?? ""}
          placeholder={fallback}
          maxLength={MAX_LOCATION}
        />
      )}
    </SettingRow>
  );
}
