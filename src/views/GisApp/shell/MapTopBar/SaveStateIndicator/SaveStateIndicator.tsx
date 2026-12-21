import { matchLiteral } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Button, Loader } from "@mantine/core";
import { IconAlertTriangle, IconCheck, IconPencil } from "@tabler/icons-react";
import { clsx } from "clsx";
import css from "@/views/GisApp/shell/MapTopBar/SaveStateIndicator/SaveStateIndicator.module.css";
import type { MapSaveStatus } from "@/views/GisApp/useAvaMapEditor/useAvaMapEditor";
import type { ReactNode } from "react";

type Props = {
  saveStatus: MapSaveStatus;
  /** Saves the map again. Offered after a failure a retry can fix. */
  onRetrySave: () => void;
  /** Loads the latest saved map. Offered after the map changed elsewhere. */
  onReloadMap: () => void;
};

type RecoveryAction = { label: string; onClick: () => void };

type SaveStateContent = {
  icon: ReactNode;
  label: string;
  recoveryAction: RecoveryAction | undefined;
};

/** Words, icon, and recovery action for the indicator's current state. */
function useSaveStateContent({
  saveStatus,
  onRetrySave,
  onReloadMap,
}: Props): SaveStateContent {
  const { t } = useLingui();
  if (saveStatus.saveState !== "failed") {
    const content = matchLiteral(saveStatus.saveState, {
      saved: {
        icon: <IconCheck size={14} stroke={1.8} />,
        label: t`All changes saved`,
      },
      saving: { icon: <Loader size={12} />, label: t`Saving` },
      unsaved: {
        icon: <IconPencil size={14} stroke={1.8} />,
        label: t`Unsaved changes`,
      },
    });
    return { ...content, recoveryAction: undefined };
  }
  const failureContent = matchLiteral(saveStatus.failureReason, {
    network: {
      label: t`Could not save: connection or server problem. Your changes are still on screen.`,
      recoveryAction: { label: t`Try again`, onClick: onRetrySave },
    },
    validation: {
      label: t`Could not save: some map settings are not valid. Your changes are still on screen.`,
      recoveryAction: undefined,
    },
    conflict: {
      label: t`Could not save: this map was changed somewhere else. Reload to see the latest version.`,
      recoveryAction: { label: t`Reload`, onClick: onReloadMap },
    },
    permission: {
      label: t`Could not save: you do not have access to edit this map.`,
      recoveryAction: undefined,
    },
  });
  return {
    icon: <IconAlertTriangle size={14} stroke={1.8} />,
    ...failureContent,
  };
}

/**
 * Reports whether the map's latest changes are persisted. After a failed
 * save it says why, and offers the action that can recover when there is
 * one: saving again, or reloading when the map changed somewhere else.
 */
export function SaveStateIndicator(props: Props): ReactNode {
  const { icon, label, recoveryAction } = useSaveStateContent(props);
  const isFailed = props.saveStatus.saveState === "failed";

  return (
    <div className={css.saveStateIndicator}>
      <span
        className={clsx(
          css.saveStateIndicatorStatus,
          isFailed && css.saveStateIndicatorStatusFailed,
        )}
        role="status"
        aria-label={label}
        title={label}
      >
        {icon}
        <span className={css.saveStateIndicatorLabel}>{label}</span>
      </span>
      {recoveryAction ? (
        <Button
          className={css.saveStateIndicatorAction}
          size="compact-xs"
          variant="default"
          onClick={recoveryAction.onClick}
        >
          {recoveryAction.label}
        </Button>
      ) : null}
    </div>
  );
}
