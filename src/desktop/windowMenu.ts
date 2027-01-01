import { objectValuesMap } from "@avandar/utils";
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
 * Called by `DesktopMenuSync` before sending menu labels to the native host
 * via `host_set_menu`.
 */
export function windowMenu(activeI18n: I18n = defaultI18n): MenuLabels {
  return objectValuesMap(MENU_LABEL_DESCRIPTORS, (descriptor) => {
    return activeI18n._(descriptor);
  });
}
