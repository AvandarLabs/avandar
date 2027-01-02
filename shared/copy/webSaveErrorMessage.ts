import { t } from "@lingui/core/macro";

/**
 * Returns the message for a save that was refused because of the item that it
 * changes. Returns `undefined` for every other reason.
 */
function _itemRefusalMessage(reason: string): string | undefined {
  switch (reason) {
    case "unavailable":
      return t`Your change was not saved, because this item is no longer available. It may have been deleted, or your access may have changed. Reload the page to see what is there now.`;
    case "deleted":
      return t`Your change was not saved, because this item was deleted. Reload the page to see what is there now.`;
    case "changed":
      return t`Someone else changed this after you opened it, so your change was not saved. Reload the page, then make your change again.`;
    case "conflict":
      return t`Your change was not saved, because an item with the same details already exists. Reload the page to see it, or change your details and try again.`;
    case "invalid_reference":
      return t`Your change was not saved, because something that it uses was deleted or is no longer available. Reload the page, then try again.`;
    default:
      return undefined;
  }
}

/**
 * Returns why a save did not go through and what to do next, for the `reason`
 * of a `SyncApplyError`.
 */
export function webSaveErrorMessage(reason: string): string {
  switch (reason) {
    case "forbidden":
      return t`You do not have permission to make this change. Ask a workspace admin for access.`;
    case "table_not_writable":
      return t`Your change was not saved, because this cannot be edited here. Reload the page, then try again or contact support.`;
    case "oversized_input":
      return t`Your change was not saved, because it is too large. Make it smaller, then try again.`;
    case "unsupported_table":
    case "unknown_field":
    case "invalid_data":
    case "update_required":
      return t`Your change was not saved, because this page may be out of date. Copy any text that you want to keep, reload the page, then try again.`;
    case "id_reused":
      return t`An earlier try may already have saved this. Reload the page and check before you try again.`;
    case "unconfirmed":
      return t`We could not confirm that your change was saved. Reload the page and check it before you try again.`;
    default:
      return (
        _itemRefusalMessage(reason) ??
        t`Your change was not saved. Reload the page, then try again.`
      );
  }
}
