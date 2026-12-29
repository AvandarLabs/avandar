import { matchLiteral } from "@avandar/utils";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Button, Loader } from "@mantine/core";
import { IconAlertTriangle, IconCheck, IconPencil } from "@tabler/icons-react";
import { clsx } from "clsx";
import { SaveFailureDetails } from "@/views/GisApp/shell/MapTopBar/SaveStateIndicator/SaveFailureDetails";
import css from "@/views/GisApp/shell/MapTopBar/SaveStateIndicator/SaveStateIndicator.module.css";
import type {
  MapSaveFailureReason,
  MapSaveStatus,
} from "@/views/GisApp/useAvaMapEditor/useAvaMapEditor";
import type { I18n } from "@lingui/core";
import type { ReactNode } from "react";

type Props = {
  saveStatus: MapSaveStatus;
  /** Saves the map again. Offered after a failure a retry can fix. */
  onRetrySave: () => void;
  /** Loads the latest saved map. Offered after the map changed elsewhere. */
  onReloadMap: () => void;
};

type SaveStateContent = {
  icon: ReactNode;
  label: string;
  recoveryAction: { label: string; onClick: () => void } | undefined;
};

/** Words, icon, and recovery action when the latest save failed. */
function _makeFailedSaveStateContent({
  failureReason,
  onRetrySave,
  onReloadMap,
  i18n,
}: Readonly<{
  failureReason: MapSaveFailureReason;
  onRetrySave: () => void;
  onReloadMap: () => void;
  i18n: I18n;
}>): SaveStateContent {
  return {
    icon: <IconAlertTriangle size={14} stroke={1.8} />,
    ...matchLiteral(failureReason, {
      network: {
        label: i18n._(
          msg`Could not save: connection or server problem. Your changes are still on screen.`,
        ),
        recoveryAction: {
          label: i18n._(msg`Try again`),
          onClick: onRetrySave,
        },
      },
      validation: {
        label: i18n._(
          msg`Could not save: some map settings are not valid. Your changes are still on screen.`,
        ),
        recoveryAction: undefined,
      },
      conflict: {
        label: i18n._(
          msg`Could not save: this map was changed somewhere else. Reload to see the latest version.`,
        ),
        recoveryAction: { label: i18n._(msg`Reload`), onClick: onReloadMap },
      },
      permission: {
        label: i18n._(
          msg`Could not save: you do not have access to edit this map.`,
        ),
        recoveryAction: undefined,
      },
    }),
  };
}

/** Words, icon, and recovery action for the indicator's current state. */
function useSaveStateContent({
  saveStatus,
  onRetrySave,
  onReloadMap,
}: Readonly<Props>): SaveStateContent {
  const { i18n, t } = useLingui();
  if (saveStatus.failureReason !== undefined) {
    const failureContent = _makeFailedSaveStateContent({
      failureReason: saveStatus.failureReason,
      onRetrySave,
      onReloadMap,
      i18n,
    });
    const failureLabel = failureContent.label;
    return saveStatus.saveState === "saving"
      ? {
          icon: <Loader size={12} />,
          label: t`Saving again. ${failureLabel}`,
          recoveryAction: undefined,
        }
      : failureContent;
  }
  return {
    ...matchLiteral(saveStatus.saveState, {
      saved: {
        icon: <IconCheck size={14} stroke={1.8} />,
        label: t`All changes saved`,
      },
      saving: { icon: <Loader size={12} />, label: t`Saving` },
      unsaved: {
        icon: <IconPencil size={14} stroke={1.8} />,
        label: t`Unsaved changes`,
      },
    }),
    recoveryAction: undefined,
  };
}

/**
 * Reports whether the map's latest changes are persisted. After a failed
 * save it says why, and offers the action that can recover when there is
 * one: saving again, or reloading when the map changed somewhere else.
 */
export function SaveStateIndicator(props: Readonly<Props>): ReactNode {
  const { icon, label, recoveryAction } = useSaveStateContent(props);
  const hasFailure = props.saveStatus.failureReason !== undefined;
  const statusContent = (
    <>
      {icon}
      <span className={css.saveStateIndicatorLabel}>{label}</span>
    </>
  );

  return (
    <div className={css.saveStateIndicator}>
      <span
        className={clsx(
          css.saveStateIndicatorStatus,
          hasFailure && css.saveStateIndicatorStatusFailed,
        )}
        role="status"
        aria-label={label}
        title={hasFailure ? undefined : label}
      >
        {hasFailure ? (
          <SaveFailureDetails label={label}>{statusContent}</SaveFailureDetails>
        ) : (
          statusContent
        )}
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
