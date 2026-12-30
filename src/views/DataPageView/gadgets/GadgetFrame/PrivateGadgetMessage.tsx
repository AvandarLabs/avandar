import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import css from "./GadgetStateMessage.module.css";
import type { ReactNode } from "react";

/** Gives readers a generic message when private gadget data is unavailable. */
export function PrivateGadgetMessage(): ReactNode {
  return (
    <Stack className={css.message} gap="xs" align="center">
      <Text>
        <Trans>Not available</Trans>
      </Text>
    </Stack>
  );
}
