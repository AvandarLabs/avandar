import { useLingui } from "@lingui/react/macro";
import { useCallback, useMemo } from "react";
import { VizConfigPField } from "@/views/DataPagesApp/AvaPage/pfields/VizConfigPField/VizConfigPField";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { UiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AvaPageFieldProps } from "@/views/DataPagesApp/AvaPage/AvaPage.types";
import type { CustomField } from "@puckeditor/core";

/**
 * React hook that builds the Puck `CustomField` config for editing an
 * `AvaVizConfig`. Takes the workspace and data page ids at config-build time so
 * the field can resolve the right auth strategy when fetching the query
 * result columns it needs to populate its axis pickers. The field `label` is
 * translated via the Lingui macro, so this must be invoked from a React
 * component / hook.
 */
export function useVizConfigPFieldConfig(options: {
  workspaceId: Workspace.Id | undefined;
  dataPageId: DataPage.Id;
  snapshotRevision?: string;
}): CustomField<AvaVizConfig.T | UiVizConfig> {
  const { t } = useLingui();
  const { workspaceId, dataPageId, snapshotRevision } = options;

  const render = useCallback(
    ({ value, onChange }: AvaPageFieldProps<AvaVizConfig.T | UiVizConfig>) => {
      return (
        <VizConfigPField
          value={value}
          onChange={onChange}
          workspaceId={workspaceId}
          dataPageId={dataPageId}
          snapshotRevision={snapshotRevision ?? ""}
        />
      );
    },
    [workspaceId, dataPageId, snapshotRevision],
  );

  return useMemo(() => {
    return {
      label: t`Visualization Settings`,
      type: "custom",
      render,
    };
  }, [t, render]);
}
