// The text size in Settings → Appearance: three "Aa" buttons, growing like the sizes they pick.

import { DEFAULT_TEXT_SIZE, TEXT_SIZES, type TextSize } from "../../shared/text-size";

const LABELS: Record<TextSize, string> = { small: "Small", normal: "Normal", large: "Large" };

export function TextSizeField(props: { value: TextSize | undefined; onChange: (size: TextSize) => void }) {
  const current = props.value ?? DEFAULT_TEXT_SIZE;
  return (
    <div className="edit-field edit-text-size">
      <div>
        <span id="text-size-label">Text size</span>
        <small className="edit-help">The text in every widget.</small>
      </div>
      <div className="edit-text-size-choices" role="radiogroup" aria-labelledby="text-size-label">
        {TEXT_SIZES.map((size) => (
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
    </div>
  );
}
