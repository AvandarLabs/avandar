import { Trans } from "@lingui/react/macro";
import { DataFrameSetup } from "./DataFrameSetup";
import css from "./GadgetFrame.module.css";
import { GadgetStateMessage } from "./GadgetStateMessage";
import { isNothingForChoice } from "./isNothingForChoice";
import { NothingForChoice } from "./NothingForChoice";
import type { Json } from "$/types/database.types";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { GadgetFrameState } from "./makeGadgetFrameStateFromLoad/makeGadgetFrameStateFromLoad";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { ReactNode } from "react";

type DataFrameBodyProps = Pick<
  GadgetFrameProps,
  "block" | "data" | "mode" | "onChoose"
> & {
  /** The block and filters that the drawing on screen was loaded with. */
  shown: Pick<GadgetFrameProps, "block" | "scope">;
  drawing?: Extract<AnyGadgetView["drawing"], { type: "data" }>;
  state: GadgetFrameState;
  retry: () => void;
  /** Absent when the block cannot be changed, as is `chooseSettings`. */
  saveSettings?: (settings: Json) => void;
  added: (message: string) => void;
  chooseSettings?: () => void;
};

/** Chooses the content for the data gadget's current state. */
export function DataFrameBody({
  block,
  data,
  mode,
  shown,
  drawing,
  state,
  retry,
  saveSettings,
  added,
  chooseSettings,
  onChoose,
}: Readonly<DataFrameBodyProps>): ReactNode {
  if (isNothingForChoice({ state, ...shown })) {
    return (
      <NothingForChoice applied={shown.scope.applied} onChoose={onChoose} />
    );
  }
  return state.kind === "locked" ? (
    <Trans>This part can't be changed here. It's kept as it is.</Trans>
  ) : state.kind === "not_set_up" ? (
    saveSettings ? (
      <DataFrameSetup block={block} saveSettings={saveSettings} added={added} />
    ) : null
  ) : state.kind === "ready" && drawing ? (
    <div className={state.isRefreshing ? css.refreshing : css.drawing}>
      {drawing.renderWidget({
        block: shown.block,
        data,
        filters: shown.scope.applied,
        mode,
      })}
    </div>
  ) : (
    <GadgetStateMessage
      state={state}
      mode={mode}
      isMap={block.kind === "map"}
      retry={retry}
      choose={chooseSettings}
    />
  );
}
