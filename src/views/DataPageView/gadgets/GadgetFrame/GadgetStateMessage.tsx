import { Trans, useLingui } from "@lingui/react/macro";
import css from "./GadgetStateMessage.module.css";
import { UnavailableGadgetMessage } from "./UnavailableGadgetMessage";
import type { GadgetFrameState } from "./makeGadgetFrameStateFromLoad/makeGadgetFrameStateFromLoad";
import type { ReactNode } from "react";

type Props = {
  state: GadgetFrameState;
  mode: "edit" | "read" | "print";
  isMap: boolean;
  retry: () => void;
  /** Absent when other data cannot be chosen. */
  choose?: () => void;
};

/** Presents a data state without exposing source details to readers. */
export function GadgetStateMessage({
  state,
  mode,
  isMap,
  retry,
  choose,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  if (state.kind === "loading") {
    return <div className={css.skeleton} aria-label={t`Loading`} />;
  }
  if (state.kind === "empty") {
    return (
      <div className={css.message}>
        <Trans>No rows to show.</Trans>
      </div>
    );
  }
  if (state.kind !== "unavailable") {
    return null;
  }
  return (
    <UnavailableGadgetMessage
      {...{ mode, isMap, retry, choose }}
      reason={state.reason}
    />
  );
}
