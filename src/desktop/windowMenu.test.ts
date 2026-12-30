/**
 * Behavioral tests for `windowMenu`, verifying translated menu labels against
 * `HostContracts.setMenu` across English and RTL Arabic locales.
 */

import { setupI18n } from "@lingui/core";
import { describe, expect, it } from "vitest";
import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import { messages as arMessages } from "@/i18n/locales/ar/messages";
import { messages as enMessages } from "@/i18n/locales/en/messages";
import { windowMenu } from "./windowMenu";

function _makeLocaleI18n(locale: "en" | "ar"): ReturnType<typeof setupI18n> {
  return setupI18n({
    locale,
    messages: { en: enMessages, ar: arMessages },
  });
}

describe("windowMenu", () => {
  it("maps every fixed native menu label in English and validates against HostContracts", () => {
    const labels = windowMenu(_makeLocaleI18n("en"));

    expect(HostContracts.setMenu.parseRequest({ labels })).toEqual({ labels });
    expect(labels).toEqual({
      app: "Avandar",
      file: "File",
      edit: "Edit",
      window: "Window",
      help: "Help",
      about: "About Avandar",
      close: "Close Window",
      quit: "Quit Avandar",
      undo: "Undo",
      redo: "Redo",
      cut: "Cut",
      copy: "Copy",
      paste: "Paste",
      selectAll: "Select All",
      minimize: "Minimize",
      zoom: "Zoom",
    });
  });

  it("returns distinct Arabic translations when the active locale switches to Arabic", () => {
    const english = windowMenu(_makeLocaleI18n("en"));
    const arabic = windowMenu(_makeLocaleI18n("ar"));

    expect(HostContracts.setMenu.parseRequest({ labels: arabic })).toEqual({
      labels: arabic,
    });
    expect(arabic.file).not.toBe(english.file);
    expect(arabic.edit).not.toBe(english.edit);
    expect(arabic.quit).not.toBe(english.quit);
    expect(arabic.about).not.toBe(english.about);
    expect(arabic.close).not.toBe(english.close);
  });
});
