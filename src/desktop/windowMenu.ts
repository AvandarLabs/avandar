import { msg } from "@lingui/core/macro";
import { i18n as defaultI18n } from "@/i18n/i18n";
import type { MenuLabels } from "$/platform/ipc/contracts/HostContracts";
import type { I18n, MessageDescriptor } from "@lingui/core";

const MENU_LABEL_DESCRIPTORS: Record<keyof MenuLabels, MessageDescriptor> = {
  app: msg`Avandar`,
  file: msg`File`,
  edit: msg`Edit`,
  window: msg`Window`,
  help: msg`Help`,
  about: msg`About Avandar`,
  close: msg`Close Window`,
  quit: msg`Quit Avandar`,
  undo: msg`Undo`,
  redo: msg`Redo`,
  cut: msg`Cut`,
  copy: msg`Copy`,
  paste: msg`Paste`,
  selectAll: msg`Select All`,
  minimize: msg`Minimize`,
  zoom: msg`Zoom`,
};

/**
 * Returns localized labels for the fixed native desktop menu bar entries,
 * matching `HostContracts.MenuLabels`.
 *
 * Called by desktop startup and locale sync (for example `DesktopStart`)
 * before sending menu labels to the native host via `host_set_menu`.
 */
export function windowMenu(activeI18n: I18n = defaultI18n): MenuLabels {
  return {
    app: activeI18n._(MENU_LABEL_DESCRIPTORS.app),
    file: activeI18n._(MENU_LABEL_DESCRIPTORS.file),
    edit: activeI18n._(MENU_LABEL_DESCRIPTORS.edit),
    window: activeI18n._(MENU_LABEL_DESCRIPTORS.window),
    help: activeI18n._(MENU_LABEL_DESCRIPTORS.help),
    about: activeI18n._(MENU_LABEL_DESCRIPTORS.about),
    close: activeI18n._(MENU_LABEL_DESCRIPTORS.close),
    quit: activeI18n._(MENU_LABEL_DESCRIPTORS.quit),
    undo: activeI18n._(MENU_LABEL_DESCRIPTORS.undo),
    redo: activeI18n._(MENU_LABEL_DESCRIPTORS.redo),
    cut: activeI18n._(MENU_LABEL_DESCRIPTORS.cut),
    copy: activeI18n._(MENU_LABEL_DESCRIPTORS.copy),
    paste: activeI18n._(MENU_LABEL_DESCRIPTORS.paste),
    selectAll: activeI18n._(MENU_LABEL_DESCRIPTORS.selectAll),
    minimize: activeI18n._(MENU_LABEL_DESCRIPTORS.minimize),
    zoom: activeI18n._(MENU_LABEL_DESCRIPTORS.zoom),
  };
}
