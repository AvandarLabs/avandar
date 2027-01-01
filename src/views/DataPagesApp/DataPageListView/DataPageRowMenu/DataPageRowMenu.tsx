import { Menu } from "@mantine/core";
import { useState } from "react";
import { DataPageRowMenuDropdown } from "./DataPageRowMenuDropdown";
import { DataPageRowMenuTrigger } from "./DataPageRowMenuTrigger";
import { useCanEditDataPage } from "./useCanEditDataPage";
import { useCopyDataPageAction } from "./useCopyDataPageAction";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";
import type { ReactNode } from "react";

type Props = {
  row: DataPageRow;
  workspaceSlug: string;
  pageType: DataPageType;
  isChangingType: boolean;
  onChangeType: (pageType: DataPageType) => void;
};

/** Gives DataPageTableRow its reader link and allowed page actions. */
export function DataPageRowMenu({
  row,
  workspaceSlug,
  pageType,
  isChangingType,
  onChangeType,
}: Readonly<Props>): ReactNode {
  const [isOpen, setIsOpen] = useState(false);
  const [isTypeMenuOpen, setIsTypeMenuOpen] = useState(false);
  const permissions = useCanEditDataPage({ row, isOpen });
  const { copyDataPage, isCopying } = useCopyDataPageAction();

  return (
    <Menu
      opened={isOpen}
      onChange={(opened) => {
        setIsOpen(opened);
        if (!opened) {
          setIsTypeMenuOpen(false);
        }
      }}
      position="bottom-end"
      returnFocus
    >
      <DataPageRowMenuTrigger title={row.title} isCopying={isCopying} />
      <DataPageRowMenuDropdown
        row={row}
        workspaceSlug={workspaceSlug}
        pageType={pageType}
        isChangingType={isChangingType}
        onChangeType={onChangeType}
        isTypeMenuOpen={isTypeMenuOpen}
        setIsTypeMenuOpen={setIsTypeMenuOpen}
        {...permissions}
        copyDataPage={copyDataPage}
      />
    </Menu>
  );
}
