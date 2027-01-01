import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import type { ReactNode } from "react";

/** Offers today's date in the active language. */
export function DateSuggestion({
  onUse,
}: {
  onUse: (date: string) => void;
}): ReactNode {
  const { t, i18n } = useLingui();
  return (
    <Button
      variant="subtle"
      color="neutral"
      size="compact-xs"
      onClick={() => {
        onUse(
          new Intl.DateTimeFormat(i18n.locale, {
            dateStyle: "long",
          }).format(new Date()),
        );
      }}
    >{t`Use today`}</Button>
  );
}
