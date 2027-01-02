import { match } from "ts-pattern";
import { ReaderMapAccess } from "../MapGadget/ReaderMapAccess";
import { ResettableGadgetBoundary } from "./ResettableGadgetBoundary";
import type { MapGadgetSettings } from "$/models/DataPage/gadgets/MapGadgetDescriptor/MapGadgetDescriptor";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { GadgetFrameState } from "./makeGadgetFrameStateFromLoad/makeGadgetFrameStateFromLoad";
import type { useDataFrameState } from "./useDataFrameState";
import type { ReactNode } from "react";

type Props = Pick<GadgetFrameProps, "mode" | "block" | "data"> & {
  frame: Pick<
    ReturnType<typeof useDataFrameState>,
    "shown" | "state" | "retry"
  >;
  mapId: string;
  renderFrame: (
    options: Readonly<{
      presented: GadgetFrameState;
      retry?: () => void;
    }>,
  ) => ReactNode;
};

/** Renders DataFrame's live map with the surrounding gadget frame. */
export function DataFrameMap({
  mode,
  block,
  data,
  frame,
  mapId,
  renderFrame,
}: Readonly<Props>): ReactNode {
  const { state } = frame;
  // The map descriptor validated the settings of the block being drawn.
  const { view: camera } = frame.shown.block.settings as MapGadgetSettings;
  return (
    <ResettableGadgetBoundary kind={block.kind} mode={mode} retry={frame.retry}>
      <ReaderMapAccess
        key={camera.type === "bookmark" ? camera.bookmarkId : camera.type}
        data={data}
        mapId={mapId}
        renderFrame={(access, retry) => {
          return match(access)
            .with("ready", () => {
              return renderFrame({ presented: state });
            })
            .with("loading", () => {
              return renderFrame({ presented: { kind: "loading" } });
            })
            .with("noAccess", () => {
              return renderFrame({
                presented: { kind: "unavailable", reason: "restricted" },
              });
            })
            .with("failed", () => {
              return renderFrame({
                presented: { kind: "unavailable", reason: "failed" },
                retry,
              });
            })
            .exhaustive();
        }}
      />
    </ResettableGadgetBoundary>
  );
}
