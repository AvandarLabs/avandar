import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Menu } from "@mantine/core";
import { IconChevronDown } from "@tabler/icons-react";
import { useState } from "react";
import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import { useNuxExplorerSaveMenu } from "@/components/Nux/NuxTour/useNuxExplorerSaveMenu";
import { DataExplorerOpenDatasetMenuItems } from "@/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerOpenDatasetMenuItems";
import { DataExplorerSaveAsMenuItems } from "@/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerSaveAsMenuItems";
import { RunQueryFirstHint } from "@/views/DataExplorerApp/DataExplorerSaveMenu/RunQueryFirstHint";
import { useSaveOverDataset } from "@/views/DataExplorerApp/DataExplorerSaveMenu/useSaveOverDataset/useSaveOverDataset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { UnknownDataFrame } from "@avandar/utils";
import type { ReactNode } from "react";

type Props = {
  savableSql: string | undefined;
  queryResultData: UnknownDataFrame;
  queryResultColumns: readonly QueryResult.Column[];
  dateColumns: ReadonlySet<string>;
  workspaceSlug: string;
};

function isSaveActionDisabled(props: Readonly<Props>): boolean {
  return props.queryResultData.length === 0 || props.savableSql === undefined;
}

/**
 * The Data Explorer toolbar's Save dropdown.
 *
 * Owns save-over/delete for an open dataset alongside save-as and save-to-
 * dashboard, because all four are reachable only from this menu.
 */
export function DataExplorerSaveMenu(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { shouldHoldOpen, shouldForceCreateMode } = useNuxExplorerSaveMenu();
  const [saveOverDataset, isSavingOver] = useSaveOverDataset();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const runAQueryFirstHint =
    props.savableSql === undefined ? (
      <RunQueryFirstHint label={t`Run a query first.`} />
    ) : null;
  return (
    <Menu
      shadow="md"
      width={240}
      opened={isMenuOpen || shouldHoldOpen}
      onChange={setIsMenuOpen}
      closeOnClickOutside={!shouldHoldOpen}
    >
      <Menu.Target>
        <Button
          variant="outline"
          color="neutral"
          size="compact-sm"
          rightSection={<IconChevronDown size={16} />}
          {...NuxAnchors.props(NuxAnchors.ids.explorerSaveMenu)}
        >
          <Trans>Save</Trans>
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <DataExplorerOpenDatasetMenuItems
          saveOverDataset={saveOverDataset}
          isSavingOver={isSavingOver}
        />
        <DataExplorerSaveAsMenuItems
          {...props}
          savableSql={props.savableSql ?? ""}
          isSaveDisabled={isSaveActionDisabled(props)}
          runAQueryFirstHint={runAQueryFirstHint}
          shouldForceCreateMode={shouldForceCreateMode}
        />
      </Menu.Dropdown>
    </Menu>
  );
}
