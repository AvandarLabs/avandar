import { Trans, useLingui } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import { modals } from "@mantine/modals";
import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import { SaveAsNewDatasetForm } from "@/views/DataExplorerApp/SaveAsNewDatasetForm/SaveAsNewDatasetForm";
import { SaveToDashboardModal } from "@/views/DataExplorerApp/SaveToDashboardModal/SaveToDashboardModal";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { QueryResultColumnBindingRegistry } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types";
import type { UnknownDataFrame } from "@avandar/utils";
import type { ReactNode } from "react";

type Props = {
  savableSql: string;
  queryResultData: UnknownDataFrame;
  queryResultColumns: readonly QueryResult.Column[];
  dateColumns: ReadonlySet<string>;
  workspaceSlug: string;
  isSaveDisabled: boolean;
  runAQueryFirstHint: ReactNode;
  shouldForceCreateMode: boolean;
};

type OpenSaveAsNewDatasetModalOptions = {
  dateColumns: ReadonlySet<string>;
  queryResultColumns: readonly QueryResult.Column[];
  queryResultData: UnknownDataFrame;
  savableSql: string;
  title: string;
};

function _openSaveAsNewDatasetModal(
  options: OpenSaveAsNewDatasetModalOptions,
): void {
  const modalId = modals.open({
    title: options.title,
    size: "xl",
    children: (
      <SaveAsNewDatasetForm
        queryResultData={options.queryResultData}
        columns={options.queryResultColumns}
        dateColumns={options.dateColumns}
        rawSql={options.savableSql}
        onSaveSuccess={() => {
          modals.close(modalId);
        }}
      />
    ),
  });
}

type OpenSaveToDashboardModalOptions = {
  columnBindings: QueryResultColumnBindingRegistry;
  forceCreateMode: boolean;
  nlPrompt: string | undefined;
  savableSql: string;
  vizConfig: ReturnType<typeof DataExplorerStateManager.useState>["vizConfig"];
  workspaceSlug: string;
};

function _openSaveToDashboardModal(
  options: OpenSaveToDashboardModalOptions,
): void {
  const modalId = modals.open({
    withCloseButton: true,
    size: "lg",
    children: (
      <SaveToDashboardModal
        columnBindings={options.columnBindings}
        rawSql={options.savableSql}
        prompt={options.nlPrompt}
        vizType={options.vizConfig.vizType}
        vizConfig={options.vizConfig}
        workspaceSlug={options.workspaceSlug}
        forceCreateMode={options.forceCreateMode}
        onClose={() => {
          modals.close(modalId);
        }}
      />
    ),
  });
}

/** Save-as-dataset and save-to-dashboard items in the Explorer Save menu. */
export function DataExplorerSaveAsMenuItems(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const state = DataExplorerStateManager.useState();
  return (
    <>
      <Menu.Item
        disabled={props.isSaveDisabled}
        rightSection={props.runAQueryFirstHint}
        onClick={() => {
          _openSaveAsNewDatasetModal({
            dateColumns: props.dateColumns,
            queryResultColumns: props.queryResultColumns,
            queryResultData: props.queryResultData,
            savableSql: props.savableSql,
            title: t`Save as new dataset`,
          });
        }}
      >
        <Trans>Save as new dataset</Trans>
      </Menu.Item>
      <Menu.Item
        disabled={props.isSaveDisabled || !state.columnBindings}
        rightSection={props.runAQueryFirstHint}
        {...NuxAnchors.props(NuxAnchors.ids.explorerSaveToDashboardItem)}
        onClick={() => {
          if (!state.columnBindings) {
            return;
          }
          _openSaveToDashboardModal({
            columnBindings: state.columnBindings,
            forceCreateMode: props.shouldForceCreateMode,
            nlPrompt: state.nlPrompt,
            savableSql: props.savableSql,
            vizConfig: state.vizConfig,
            workspaceSlug: props.workspaceSlug,
          });
        }}
      >
        <Trans>Save to dashboard</Trans>
      </Menu.Item>
    </>
  );
}
