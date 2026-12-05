import { useLingui } from "@lingui/react/macro";
import { Combobox } from "@mantine/core";
import type { ReactNode } from "react";

type SearchStatusProps = {
  isSearching: boolean;
  searchFailed: boolean;
  hasResults: boolean;

  /** Whether "Nothing found" would be wrong, since other options show. */
  hasOtherOptions: boolean;
};

/**
 * The search's state when it has nothing to list, or nothing at all, in a
 * polite live region that stays mounted so each change is announced.
 */
export function ChatContextPickerSearchStatus({
  isSearching,
  searchFailed,
  hasResults,
  hasOtherOptions,
}: SearchStatusProps): ReactNode {
  const { t } = useLingui();
  const message = searchFailed
    ? t`Search failed. Try again.`
    : hasResults
      ? null
      : isSearching
        ? t`Searching…`
        : hasOtherOptions
          ? null
          : t`Nothing found`;
  return (
    <div role="status" aria-live="polite">
      {message === null ? null : <Combobox.Empty>{message}</Combobox.Empty>}
    </div>
  );
}
