// Shows the dashboard's text size: sets the multiplier the SDK's type scale (src/sdk/styles.css) is built on.

import type { DashboardSettings } from "../shared/protocol";
import { DEFAULT_TEXT_SIZE, TEXT_SCALE } from "../shared/text-size";

export function showTextSize(settings: DashboardSettings | undefined) {
  document.documentElement.style.setProperty(
    "--text-scale",
    String(TEXT_SCALE[settings?.textSize ?? DEFAULT_TEXT_SIZE]),
  );
}
