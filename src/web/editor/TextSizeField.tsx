// The text size in Settings → General: three "Aa" buttons, growing like the sizes they pick.

import { DEFAULT_TEXT_SIZE, TEXT_SIZES, type TextSize } from "../../shared/text-size";
import { SettingRow } from "./SettingRows";

const LABELS: Record<TextSize, string> = { small: "Small", normal: "Normal", large: "Large" };

export function TextSizeField(props: { value: TextSize | undefined; onChange: (size: TextSize) => void }) {
  const current = props.value ?? DEFAULT_TEXT_SIZE;
  return (
    <SettingRow label="Text size" help="The text in every widget.">
      {(labelId) => (
        <div className="edit-text-size-choices" role="radiogroup" aria-labelledby={labelId}>
          {TEXT_SIZES.map((size) => (
            // biome-ignore lint/a11y/useSemanticElements: the ARIA radio pattern on styled buttons, each showing its own size
            <button
              key={size}
              type="button"
              role="radio"
              aria-checked={size === current}
              aria-label={LABELS[size]}
              title={LABELS[size]}
              data-size={size}
              onClick={() => size !== current && props.onChange(size)}
            >
              Aa
            </button>
          ))}
        </div>
      )}
    </SettingRow>
  );
}
