import { ActionIcon } from "@mantine/core";
import { IconChevronLeft } from "@tabler/icons-react";
import { stepLayerPanelBack } from "@/views/GisApp/panels/LayerPanel/layerPanelNavigation";
import css from "./LayerSettingsPanel.module.css";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";
import type { ReactNode } from "react";

type Props = { app: GisAppState; backLabel: string };

function _leaveLayerSettings(app: GisAppState): void {
  const backTarget = stepLayerPanelBack(app.inspectorView);
  if (backTarget.page === "list") {
    app.closeLayerSettings();
    return;
  }
  app.onInspectorViewChange(backTarget.inspectorView);
}

/** Leaves the current screen in LayerSettingsPanel. */
export function LayerSettingsBackButton({
  app,
  backLabel,
}: Readonly<Props>): ReactNode {
  return (
    <ActionIcon
      className={css.backAction}
      variant="subtle"
      color="neutral"
      aria-label={backLabel}
      onClick={() => {
        _leaveLayerSettings(app);
      }}
    >
      <IconChevronLeft className={css.backIcon} size={16} stroke={1.8} />
    </ActionIcon>
  );
}
