import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";
import type { GadgetFrameState } from "./getGadgetFrameState/getGadgetFrameState";
import css from "./GadgetStateMessage.module.css";

/** Presents a data state without exposing source details to readers. */
export function GadgetStateMessage({ state, mode, isMap, retry, choose }: Readonly<{ state: GadgetFrameState; mode: "edit" | "read" | "print"; isMap: boolean; retry: () => void; choose: () => void }>): ReactNode {
  const { t } = useLingui();
  if (state.kind === "loading") return <div className={css.skeleton} aria-label={t`Loading`} />;
  if (state.kind === "empty") return <div className={css.message}><Trans>No rows to show.</Trans></div>;
  if (state.kind !== "unavailable") return null;
  return <Stack className={css.message} gap="xs" align="center">
    {mode !== "edit" && state.reason !== "failed" ? <Text><Trans>Not available</Trans></Text> : state.reason === "deleted" ? <><Text><Trans>The data behind this was deleted.</Trans></Text><Button variant="default" onClick={choose}><Trans>Choose other data</Trans></Button></> : state.reason === "restricted" ? <Text>{isMap ? <Trans>You don't have access to this map. Ask its owner to share it with you.</Trans> : <Trans>You don't have access to this data. Ask its owner to share it with you.</Trans>}</Text> : <><Text><Trans>This couldn't load.</Trans></Text><Button variant="default" onClick={retry}><Trans>Try again</Trans></Button></>}
  </Stack>;
}
