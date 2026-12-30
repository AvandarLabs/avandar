import { Trans } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import css from "./GadgetStateMessage.module.css";
import { PrivateGadgetMessage } from "./PrivateGadgetMessage";
import type { GadgetFrameState } from "./getGadgetFrameState/getGadgetFrameState";
import type { ReactNode } from "react";

type UnavailableGadgetMessageProps = {
  reason: Extract<GadgetFrameState, { kind: "unavailable" }>["reason"];
  mode: "edit" | "read" | "print";
  isMap: boolean;
  retry: () => void;
  choose: () => void;
};

/** Explains why gadget data is unavailable and offers authorized actions. */
export function UnavailableGadgetMessage(
  props: Readonly<UnavailableGadgetMessageProps>,
): ReactNode {
  const { reason, mode, isMap, retry, choose } = props;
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
          <Button variant="default" onClick={choose}>
            <Trans>Choose other data</Trans>
          </Button>
        </>
      ) : reason === "restricted" ? (
        <Text>
          {isMap ? (
            <Trans>
              You don't have access to this map. Ask its owner to share it with
              you.
            </Trans>
          ) : (
            <Trans>
              You don't have access to this data. Ask its owner to share it with
              you.
            </Trans>
          )}
        </Text>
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
