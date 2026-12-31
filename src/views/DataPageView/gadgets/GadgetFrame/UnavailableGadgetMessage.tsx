import { Trans } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import css from "./GadgetStateMessage.module.css";
import { PrivateGadgetMessage } from "./PrivateGadgetMessage";
import { RestrictedDataMessage } from "./RestrictedDataMessage";
import type { GadgetFrameState } from "./makeGadgetFrameStateFromLoad/makeGadgetFrameStateFromLoad";
import type { ReactNode } from "react";

type UnavailableGadgetMessageProps = {
  reason: Extract<GadgetFrameState, { kind: "unavailable" }>["reason"];
  mode: "edit" | "read" | "print";
  isMap: boolean;
  retry: () => void;
  /** Absent when other data cannot be chosen. */
  choose?: () => void;
};

/** Explains why gadget data is unavailable and offers authorized actions. */
export function UnavailableGadgetMessage({
  reason,
  mode,
  isMap,
  retry,
  choose,
}: Readonly<UnavailableGadgetMessageProps>): ReactNode {
  if (mode !== "edit" && reason !== "failed") {
    return <PrivateGadgetMessage />;
  }
  return (
    <Stack className={css.message} gap="xs" align="center">
      {reason === "deleted" ? (
        <>
          <Text>
            <Trans>The data behind this was deleted.</Trans>
          </Text>
          {choose ? (
            <Button variant="default" onClick={choose}>
              <Trans>Choose other data</Trans>
            </Button>
          ) : null}
        </>
      ) : reason === "restricted" ? (
        <RestrictedDataMessage isMap={isMap} />
      ) : (
        <>
          <Text>
            <Trans>This couldn't load.</Trans>
          </Text>
          <Button variant="default" onClick={retry}>
            <Trans>Try again</Trans>
          </Button>
        </>
      )}
    </Stack>
  );
}
