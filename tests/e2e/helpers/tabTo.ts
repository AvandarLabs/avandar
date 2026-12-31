import { expect } from "@playwright/test";
import { MEDIUM_WAIT } from "./timeouts";
import type { Locator } from "@playwright/test";

/** Presses Tab until the control has focus. */
export async function tabTo(
  options: Readonly<{
    control: Locator;
    /** WebKit on macOS moves to buttons only with Option and Tab. */
    tabKey: string;
  }>,
): Promise<void> {
  const { control, tabKey } = options;
  await expect(control).toBeVisible();
  await expect(async () => {
    const isFocused = await control.evaluate((element) => {
      return element === document.activeElement;
    });
    if (!isFocused) {
      await control.page().keyboard.press(tabKey);
    }
    await expect(control).toBeFocused({ timeout: 50 });
  }).toPass({ timeout: MEDIUM_WAIT, intervals: [0] });
}
