import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Loader, Select, Text } from "@mantine/core";
import type { GoogleSheetTab } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveClient.types";
import type { GoogleSheetLoad } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/useLoadGoogleSheet/useLoadGoogleSheet";
import type { ReactNode } from "react";

type Props = {
  googleSheetLoad: GoogleSheetLoad;
};

function _toTabSelectOptions(
  tabs: readonly GoogleSheetTab[] | undefined,
): Array<{ value: string; label: string }> {
  return (tabs ?? []).map((tab) => {
    return { value: String(tab.sheetId), label: tab.title };
  });
}

function _toSelectedTabValue(sheetId: number | undefined): string | null {
  return sheetId === undefined ? null : String(sheetId);
}

/** Selected spreadsheet banner, multi-tab selector, and load indicator. */
export function GoogleSheetsTabPicker({ googleSheetLoad }: Props): ReactNode {
  const { t } = useLingui();
  const { pickedSheet, availableTabs, dataSourceMetadata } = googleSheetLoad;
  if (!pickedSheet) {
    return null;
  }
  const hasTabChoice =
    (availableTabs?.length ?? 0) > 1 && dataSourceMetadata === undefined;

  return (
    <>
      <Group gap="sm" align="flex-end" wrap="wrap">
        <Text size="sm">
          <Trans>Selected document: {pickedSheet.spreadsheetName}</Trans>
        </Text>
        {googleSheetLoad.isListingTabs ? <Loader size="xs" /> : null}
      </Group>
      {hasTabChoice ? (
        <Group align="flex-end" gap="sm">
          <Select
            label={t`Tab to import`}
            description={t`One dataset is one tab.`}
            data={_toTabSelectOptions(availableTabs)}
            value={_toSelectedTabValue(googleSheetLoad.selectedTabId)}
            onChange={(value) => {
              if (value !== null) {
                googleSheetLoad.setSelectedTabId(Number(value));
              }
            }}
          />
          <Button
            variant="default"
            onClick={googleSheetLoad.onProcessSelectedTab}
            loading={googleSheetLoad.isLoadingSheet}
          >
            <Trans>Process</Trans>
          </Button>
        </Group>
      ) : googleSheetLoad.isLoadingSheet ? (
        <Loader size="xs" />
      ) : null}
    </>
  );
}
