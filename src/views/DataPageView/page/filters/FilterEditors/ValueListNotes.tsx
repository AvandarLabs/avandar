import { Trans, useLingui } from "@lingui/react/macro";
import { Loader, Text } from "@mantine/core";
import type { useValueList } from "./useValueList";
import type { ReactNode } from "react";

/** What is said under a list of values about what it does not show. */
export function ValueListNotes({
  isLoading,
  hasFailed,
  listed,
  hasMore,
}: Readonly<
  Pick<
    ReturnType<typeof useValueList>,
    "isLoading" | "hasFailed" | "listed" | "hasMore"
  >
>): ReactNode {
  const { t } = useLingui();
  return (
    <>
      {isLoading ? <Loader size="xs" aria-label={t`Loading`} /> : null}
      {!isLoading && !hasFailed && listed.length === 0 ? (
        <Text size="sm" c="neutral.7">
          <Trans>No values found.</Trans>
        </Text>
      ) : null}
      {hasMore ? (
        <Text size="xs" c="neutral.7">
          <Trans>Type to find more</Trans>
        </Text>
      ) : null}
    </>
  );
}
