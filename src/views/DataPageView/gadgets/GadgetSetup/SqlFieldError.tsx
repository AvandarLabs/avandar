import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ReactNode } from "react";

/** Shows a validation or execution error for author-written SQL. */
export function SqlFieldError({
  failure,
}: {
  failure: string | boolean;
}): ReactNode {
  return failure ? (
    <Text role="alert" size="sm">
      {typeof failure === "string" ? (
        failure
      ) : (
        <Trans>This couldn't run. Check your SQL and try again.</Trans>
      )}
    </Text>
  ) : null;
}
