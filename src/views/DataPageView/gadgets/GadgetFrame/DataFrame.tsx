import { useLingui } from "@lingui/react/macro";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { ReaderMapAccess } from "../MapGadget/ReaderMapAccess";
import { DataFrameContent } from "./DataFrameContent";
import { DataFrameFilterLine } from "./DataFrameFilterLine";
import { DataFrameSection } from "./DataFrameSection";
import { DataFrameTitle } from "./DataFrameTitle";
import { getAutomaticTitle } from "./getAutomaticTitle";
import { ResettableGadgetBoundary } from "./ResettableGadgetBoundary";
import { useDataFrameEditing } from "./useDataFrameEditing";
import { useDataFrameState } from "./useDataFrameState";
import type { MapGadgetSettings } from "$/models/DataPage/gadgets/MapGadgetDescriptor/MapGadgetDescriptor";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { GadgetFrameState } from "./makeGadgetFrameStateFromLoad/makeGadgetFrameStateFromLoad";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { ReactNode } from "react";

type DataFrameProps = Readonly<
  GadgetFrameProps & { view: AnyGadgetView | undefined }
>;

function useDataFrame({ view, ...gadgetProps }: DataFrameProps) {
  const { block, onChange } = gadgetProps;
  const { i18n } = useLingui();
  const { shown, state, retry } = useDataFrameState(gadgetProps);
  const drawing = view?.drawing.type === "data" ? view.drawing : undefined;
  const shownDescriptor = GadgetDescriptors.openBlock(shown.block);
  const automatic = getAutomaticTitle({
    block: shown.block,
    hasDescriptor: !!shownDescriptor,
    view,
    i18n,
  });
  const editor = useDataFrameEditing({ block, onChange });
  return {
    ...editor,
    shown,
    state,
    retry,
    drawing,
    automatic,
    shownRequest: shownDescriptor?.loadRequest,
  };
}

/** Draws an interactive gadget and its data state. */
export function DataFrame({ mode, ...gadgetProps }: DataFrameProps): ReactNode {
  const { t } = useLingui();
  const frame = useDataFrame({ mode, ...gadgetProps });
  const { block, data, onChange } = gadgetProps;
  const { state, shownRequest, setSettingsOpen } = frame;
  if (
    (state.kind === "locked" || state.kind === "not_set_up") &&
    mode !== "edit"
  ) {
    return null;
  }
  const renderFrame = (
    presented: GadgetFrameState,
    retry = frame.retry,
  ): ReactNode => {
    const privateUnavailable =
      mode !== "edit" &&
      presented.kind === "unavailable" &&
      presented.reason !== "failed";
    const name =
      block.kind === "map" &&
      mode !== "edit" &&
      (presented.kind !== "ready" || presented.isPlaceholderData)
        ? undefined
        : block.name;
    return (
      <DataFrameSection
        ref={frame.region}
        title={privateUnavailable ? t`Not available` : name || frame.automatic}
        kind={block.kind}
        state={presented}
        announcement={frame.announcement}
      >
        {privateUnavailable ? null : (
          <DataFrameTitle mode={mode} {...gadgetProps} {...frame} name={name} />
        )}
        {privateUnavailable ? null : (
          <DataFrameFilterLine
            {...gadgetProps}
            mode={mode}
            shown={frame.shown}
            state={presented}
            addedFilterId={frame.addedFilterId}
            closeAddedFilter={frame.closeAddedFilter}
          />
        )}
        <DataFrameContent
          mode={mode}
          {...gadgetProps}
          {...frame}
          state={presented}
          retry={retry}
          saveSettings={onChange && frame.saveSettings}
          chooseSettings={
            onChange &&
            (() => {
              setSettingsOpen(true);
            })
          }
        />
      </DataFrameSection>
    );
  };
  if (
    mode === "edit" ||
    block.kind !== "map" ||
    state.kind !== "ready" ||
    shownRequest?.type !== "map"
  ) {
    return renderFrame(state);
  }
  // The map descriptor validated the settings of the block being drawn.
  const { view: camera } = frame.shown.block.settings as MapGadgetSettings;
  return (
    <ResettableGadgetBoundary kind={block.kind} mode={mode} retry={frame.retry}>
      <ReaderMapAccess
        key={camera.type === "bookmark" ? camera.bookmarkId : camera.type}
        data={data}
        mapId={shownRequest.mapId}
        renderFrame={(access, retry) => {
          switch (access) {
            case "ready":
              return renderFrame(state);
            case "loading":
              return renderFrame({ kind: "loading" });
            case "noAccess":
              return renderFrame({ kind: "unavailable", reason: "restricted" });
            case "failed":
              return renderFrame(
                { kind: "unavailable", reason: "failed" },
                retry,
              );
          }
        }}
      />
    </ResettableGadgetBoundary>
  );
}
