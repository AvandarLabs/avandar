import { Suspense } from "react";
import { GadgetSettingsContext } from "@/views/DataPageView/gadgets/GadgetSettingsContext";
import { BlockFilterSettings } from "@/views/DataPageView/page/filters/BlockFilterSettings/BlockFilterSettings";
import { GadgetSettingsContent } from "./GadgetSettingsContent";
import { GadgetTitleSwitch } from "./GadgetTitleSwitch";
import { GadgetToolbar } from "./GadgetToolbar";
import { ResettableGadgetBoundary } from "./ResettableGadgetBoundary";
import type { Json } from "$/types/database.types";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { GadgetFrameState } from "./makeGadgetFrameStateFromLoad/makeGadgetFrameStateFromLoad";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { ReactNode } from "react";

/** Shares the settings toolbar inputs with DataFrameTitle. */
export type DataFrameToolbarProps = Pick<
  GadgetFrameProps,
  "block" | "onChange" | "mode" | "data" | "filters"
> & {
  drawing?: Extract<AnyGadgetView["drawing"], { type: "data" }>;
  state: GadgetFrameState;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  saveSettings: (settings: Json) => void;
  openAddedFilter: (filterId: string) => void;
};

function _canEditSettings(state: GadgetFrameState): boolean {
  return state.kind !== "not_set_up" && state.kind !== "locked";
}

function _getSettingsRows(state: GadgetFrameState) {
  return state.kind === "ready" && state.result.type === "rows"
    ? state.result.rows
    : undefined;
}

/** What the open settings form of a block is given. */
function _makeSettingsContext({
  block,
  state,
  filters,
  data,
  onChange,
  openAddedFilter,
}: Pick<DataFrameToolbarProps, "block" | "state" | "data"> &
  Required<
    Pick<DataFrameToolbarProps, "filters" | "onChange" | "openAddedFilter">
  >) {
  return {
    blockId: block.id,
    isPlaceholderData: state.kind === "ready" && state.isPlaceholderData,
    result: _getSettingsRows(state),
    showTitleControl: <GadgetTitleSwitch {...{ block, onChange }} />,
    filterSettings: (
      <BlockFilterSettings
        {...{ block, filters, data, onChange }}
        onAdded={openAddedFilter}
      />
    ),
  };
}

/** Provides the editable settings popover for a ready data gadget. */
export function DataFrameToolbar({
  mode,
  drawing,
  settingsOpen,
  setSettingsOpen,
  saveSettings,
  onChange,
  filters = [],
  ...props
}: Readonly<DataFrameToolbarProps>): ReactNode {
  const { block, state } = props;
  if (mode !== "edit" || !onChange || !drawing || !_canEditSettings(state)) {
    return null;
  }
  return (
    <GadgetToolbar
      kind={block.kind}
      opened={settingsOpen}
      setOpened={setSettingsOpen}
    >
      <GadgetSettingsContext.Provider
        value={_makeSettingsContext({ ...props, onChange, filters })}
      >
        <ResettableGadgetBoundary
          kind={block.kind}
          mode={mode}
          retry={() => {}}
        >
          <Suspense fallback={null}>
            <GadgetSettingsContent
              drawing={drawing}
              settings={block.settings}
              onChange={saveSettings}
            />
          </Suspense>
        </ResettableGadgetBoundary>
      </GadgetSettingsContext.Provider>
    </GadgetToolbar>
  );
}
