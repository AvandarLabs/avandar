/**
 * Behavioral tests for `windowMenu`, verifying translated menu labels against
 * `HostContracts.setMenu` across English and RTL Arabic locales.
 */

import { afterEach, describe, expect, it } from "vitest";
import { HostContracts } from "$/platform/ipc/contracts/HostContracts";
import { activateLocale } from "@/i18n/i18n";
import { windowMenu } from "./windowMenu";

afterEach(async () => {
  await activateLocale("en");
});

describe("windowMenu", () => {
  it("maps every fixed native menu label in English and validates against HostContracts", async () => {
    await activateLocale("en");
    const labels = windowMenu();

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

  it("returns distinct Arabic translations when the active locale switches to Arabic", async () => {
    await activateLocale("en");
    const english = windowMenu();

    await activateLocale("ar");
    const arabic = windowMenu();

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
