import { Suspense } from "react";
import { GadgetSettingsContext } from "@/views/DataPageView/gadgets/GadgetSettingsContext";
import { GadgetTitleSwitch } from "./GadgetTitleSwitch";
import { GadgetToolbar } from "./GadgetToolbar";
import { ResettableGadgetBoundary } from "./ResettableGadgetBoundary";
import type { Json } from "$/types/database.types";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { GadgetFrameState } from "./getGadgetFrameState/getGadgetFrameState";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { ReactNode } from "react";

/** Shares the settings toolbar inputs with DataFrameTitle. */
export type DataFrameToolbarProps = Pick<
  GadgetFrameProps,
  "block" | "onChange" | "mode"
> & {
  drawing?: Extract<AnyGadgetView["drawing"], { type: "data" }>;
  state: GadgetFrameState;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  saveSettings: (settings: Json) => void;
};

function SettingsContent({
  drawing,
  settings,
  onChange,
}: {
  drawing: Extract<AnyGadgetView["drawing"], { type: "data" }>;
  settings: Json;
  onChange: (settings: Json) => void;
}): ReactNode {
  return drawing.renderSettings({ settings, onChange });
}

/** Provides the editable settings popover for a ready data gadget. */
export function DataFrameToolbar(props: DataFrameToolbarProps): ReactNode {
  const { block, onChange, mode, drawing, state } = props;
  const { settingsOpen, setSettingsOpen, saveSettings } = props;
  if (
    mode !== "edit" ||
    !drawing ||
    state.kind === "not_set_up" ||
    state.kind === "locked"
  ) {
    return null;
  }
  return (
    <GadgetToolbar
      kind={block.kind}
      opened={settingsOpen}
      setOpened={setSettingsOpen}
    >
      <GadgetSettingsContext.Provider
        value={{
          blockId: block.id,
          isPlaceholderData: state.kind === "ready" && state.isPlaceholderData,
          result:
            state.kind === "ready" && state.result.type === "rows"
              ? state.result.rows
              : undefined,
          showTitleControl: <GadgetTitleSwitch {...{ block, onChange }} />,
        }}
      >
        <ResettableGadgetBoundary
          kind={block.kind}
          mode={mode}
          retry={() => {}}
        >
          <Suspense fallback={null}>
            <SettingsContent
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
