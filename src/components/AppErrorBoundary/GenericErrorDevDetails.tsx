import { Trans } from "@lingui/react/macro";
import { Button, Code, Stack } from "@mantine/core";
import { useState } from "react";
import type { ReactNode } from "react";

type Props = {
  message: string;
};

/** Development-only expandable error detail panel for `GenericError`. */
export function GenericErrorDevDetails({
  message,
}: Readonly<Props>): ReactNode {
  const [showDetails, setShowDetails] = useState(false);

  return (
    <Stack gap="xs" w="100%">
      <Button
        variant="subtle"
        size="xs"
        onClick={() => {
          setShowDetails((shown) => {
            return !shown;
          });
        }}
      >
        {showDetails ? (
          <Trans>Hide details</Trans>
        ) : (
          <Trans>Show details</Trans>
        )}
      </Button>
      {showDetails ? <Code block>{message}</Code> : null}
    </Stack>
  );
}
