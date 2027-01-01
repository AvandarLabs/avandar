import { useLingui } from "@lingui/react/macro";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { DataFrameContent } from "./DataFrameContent";
import { DataFrameFilterLine } from "./DataFrameFilterLine";
import { DataFrameSection } from "./DataFrameSection";
import { DataFrameTitle } from "./DataFrameTitle";
import { getAutomaticTitle } from "./getAutomaticTitle";
import { useDataFrameEditing } from "./useDataFrameEditing";
import { useDataFrameState } from "./useDataFrameState";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { ReactNode } from "react";

type DataFrameProps = Readonly<
  GadgetFrameProps & { view: AnyGadgetView | undefined }
>;

function useDataFrame({ view, ...gadgetProps }: DataFrameProps) {
  const { block, mode, onChange } = gadgetProps;
  const { t, i18n } = useLingui();
  const { shown, state, retry } = useDataFrameState(gadgetProps);
  const drawing = view?.drawing.type === "data" ? view.drawing : undefined;
  const automatic = getAutomaticTitle({
    block: shown.block,
    hasDescriptor: !!GadgetDescriptors.openBlock(shown.block),
    view,
    i18n,
  });
  const privateUnavailable =
    mode !== "edit" &&
    state.kind === "unavailable" &&
    state.reason !== "failed";
  const name =
    block.kind === "map" &&
    mode !== "edit" &&
    (state.kind !== "ready" || state.isPlaceholderData)
      ? undefined
      : block.name;
  const title = privateUnavailable ? t`Not available` : name || automatic;
  const editor = useDataFrameEditing({ block, onChange });
  return {
    ...editor,
    shown,
    state,
    retry,
    drawing,
    automatic,
    name,
    privateUnavailable,
    title,
  };
}

/** Draws an interactive gadget and its data state. */
export function DataFrame({ mode, ...gadgetProps }: DataFrameProps): ReactNode {
  const frame = useDataFrame({ mode, ...gadgetProps });
  const { state, privateUnavailable, setSettingsOpen } = frame;
  if (
    (state.kind === "locked" || state.kind === "not_set_up") &&
    mode !== "edit"
  ) {
    return null;
  }
  return (
    <DataFrameSection
      ref={frame.region}
      title={frame.title}
      kind={gadgetProps.block.kind}
      state={state}
      announcement={frame.announcement}
    >
      {privateUnavailable ? null : (
        <DataFrameTitle mode={mode} {...gadgetProps} {...frame} />
      )}
      {privateUnavailable ? null : (
        <DataFrameFilterLine
          {...gadgetProps}
          mode={mode}
          shown={frame.shown}
          state={state}
          addedFilterId={frame.addedFilterId}
          closeAddedFilter={frame.closeAddedFilter}
        />
      )}
      <DataFrameContent
        mode={mode}
        {...gadgetProps}
        {...frame}
        saveSettings={gadgetProps.onChange && frame.saveSettings}
        chooseSettings={
          gadgetProps.onChange &&
          (() => {
            setSettingsOpen(true);
          })
        }
      />
    </DataFrameSection>
  );
}
