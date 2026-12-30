import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ReactNode } from "react";

/** Explains how to request access to a gadget's data. */
export function RestrictedDataMessage({
  isMap,
}: Readonly<{ isMap: boolean }>): ReactNode {
  return (
    <Text>
      {isMap ? (
        <Trans>
          You don't have access to this map. Ask its owner to share it with you.
        </Trans>
      ) : (
        <Trans>
          You don't have access to this data. Ask its owner to share it with
          you.
        </Trans>
      )}
    </Text>
  );
}
