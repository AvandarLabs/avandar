import { Trans } from "@lingui/react/macro";
import { Loader, Menu } from "@mantine/core";
import { usePlatformInfo } from "@/hooks/usePlatformInfo/usePlatformInfo";
import { DataPageRowMenuStatus } from "./DataPageRowMenuStatus";
import { DataPageRowOpenItem } from "./DataPageRowOpenItem";
import { DataPageTypeSubmenu } from "./DataPageTypeSubmenu";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";
import type { ReactNode } from "react";

type Props = {
  row: DataPageRow;
  workspaceSlug: string;
  pageType: DataPageType;
  isChangingType: boolean;
  onChangeType: (pageType: DataPageType) => void;
  isTypeMenuOpen: boolean;
  setIsTypeMenuOpen: (open: boolean) => void;
  canEdit: boolean;
  canCopy: boolean;
  canOfferCopy: boolean;
  isCopyUnconfirmed: boolean;
  isChecking: boolean;
  isUnavailable: boolean;
  copyDataPage: (dataPage: DataPage.T) => void;
};

/** Presents the reader link and the available actions for a page. */
export function DataPageRowMenuDropdown(props: Readonly<Props>): ReactNode {
  const { row, isChecking, isUnavailable, canEdit } = props;
  const platform = usePlatformInfo();
  const actionsDisabled = isChecking || isUnavailable;
  const loader = isChecking ? <Loader size={14} /> : null;
  const showCopy =
    platform === "web" &&
    (props.canCopy || (props.canOfferCopy && actionsDisabled));
  return (
    <Menu.Dropdown>
      <DataPageRowOpenItem
        workspaceSlug={props.workspaceSlug}
        dataPageId={row.dataPage.id}
      />
      {showCopy ? (
        <Menu.Item
          disabled={actionsDisabled || props.isCopyUnconfirmed}
          leftSection={loader}
          onClick={() => {
            return props.copyDataPage(row.dataPage);
          }}
        >
          <Trans>Make a copy</Trans>
        </Menu.Item>
      ) : null}
      {actionsDisabled || props.isChangingType ? (
        <Menu.Item disabled leftSection={loader}>
          <Trans>Change type</Trans>
        </Menu.Item>
      ) : canEdit ? (
        <DataPageTypeSubmenu
          opened={props.isTypeMenuOpen}
          onOpenChange={props.setIsTypeMenuOpen}
          pageType={props.pageType}
          onChangeType={props.onChangeType}
        />
      ) : null}
      <DataPageRowMenuStatus
        isUnavailable={isUnavailable}
        isChecking={isChecking}
        canEdit={canEdit}
      />
    </Menu.Dropdown>
  );
}
