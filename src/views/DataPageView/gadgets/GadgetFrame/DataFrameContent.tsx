import { DataFrameBody } from "./DataFrameBody";
import css from "./GadgetFrame.module.css";
import { ResettableGadgetBoundary } from "./ResettableGadgetBoundary";
import type { Json } from "$/types/database.types";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { GadgetFrameState } from "./makeGadgetFrameStateFromLoad/makeGadgetFrameStateFromLoad";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { ReactNode } from "react";

type DataFrameContentProps = Pick<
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

/** Renders the data, setup, or status inside the data gadget's boundary. */
export function DataFrameContent({
  block,
  mode,
  retry,
  ...contentProps
}: Readonly<DataFrameContentProps>): ReactNode {
  return (
    <div data-gadget-body="" className={css.gadgetFrameBody}>
      <ResettableGadgetBoundary kind={block.kind} mode={mode} retry={retry}>
        <DataFrameBody
          block={block}
          mode={mode}
          retry={retry}
          {...contentProps}
        />
      </ResettableGadgetBoundary>
    </div>
  );
}
