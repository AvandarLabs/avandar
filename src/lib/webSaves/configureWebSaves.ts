import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { configureApplyOnServer } from "$/RdbCrudClient/applyOnServer/applyOnServer";
import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";

/**
 * Returns the message for a save that was refused because of the item that it
 * changes. Returns `undefined` for every other reason.
 */
function _getItemRefusalMessage(reason: string): string | undefined {
  switch (reason) {
    case "unavailable":
      return i18n._(
        msg`Your change was not saved, because this item is no longer available. It may have been deleted, or your access may have changed. Reload the page to see what is there now.`,
      );
    case "deleted":
      return i18n._(
        msg`Your change was not saved, because this item was deleted. Reload the page to see what is there now.`,
      );
    case "changed":
      return i18n._(
        msg`Someone else changed this after you opened it, so your change was not saved. Reload the page, then make your change again.`,
      );
    case "conflict":
      return i18n._(
        msg`Your change was not saved, because an item with the same details already exists. Reload the page to see it, or change your details and try again.`,
      );
    case "invalid_reference":
      return i18n._(
        msg`Your change was not saved, because something that it uses was deleted or is no longer available. Reload the page, then try again.`,
      );
    default:
      return undefined;
  }
}

/**
 * Returns why a save did not go through and what to do next, for the `reason`
 * of a `SyncApplyError`.
 */
function _getWebSaveErrorMessage(reason: string): string {
  switch (reason) {
    case "forbidden":
    case "table_not_writable":
      return i18n._(
        msg`You do not have permission to make this change. Ask a workspace admin for access.`,
      );
    case "oversized_input":
      return i18n._(
        msg`Your change was not saved, because it is too large. Make it smaller, then try again.`,
      );
    case "unsupported_table":
    case "unknown_field":
    case "invalid_data":
    case "update_required":
      return i18n._(
        msg`Your change was not saved, because this page may be out of date. Copy any text that you want to keep, reload the page, then try again.`,
      );
    case "unconfirmed":
      return i18n._(
        msg`We could not confirm that your change was saved. Reload the page and check it before you try again.`,
      );
    default:
      return (
        _getItemRefusalMessage(reason) ??
        i18n._(msg`Your change was not saved. Reload the page, then try again.`)
      );
  }
}

/**
 * Gives web saves their translated messages and the check for a newer version
 * of the app. Call it when the page starts, before the first save.
 */
export function configureWebSaves(): void {
  configureApplyOnServer({
    getMessage: _getWebSaveErrorMessage,
    checkForUpdate: () => {
      void AppUpdateWait.checkForUpdate();
    },
  });
}
