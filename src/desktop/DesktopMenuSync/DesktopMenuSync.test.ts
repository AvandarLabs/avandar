import { setupI18n } from "@lingui/core";
import { expect, it } from "vitest";
import { messages as english } from "@/i18n/locales/en/messages";
import { DesktopMenuSync } from "./DesktopMenuSync";

it("sends the first translated native menu only after a locale activates", async () => {
  const activeI18n = setupI18n();
  const updates: string[] = [];
  const stop = DesktopMenuSync.start({
    activeI18n,
    syncMenu: async (labels) => {
      updates.push(labels.quit);
    },
  });
  try {
    await Promise.resolve();
    expect(updates).toEqual([]);
    activeI18n.loadAndActivate({ locale: "en", messages: english });
    await Promise.resolve();
    expect(updates).toEqual(["Quit Avandar"]);
  } finally {
    stop();
  }
});
