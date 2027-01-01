import { Trans, useLingui } from "@lingui/react/macro";
import { ActionIcon, Loader, Menu } from "@mantine/core";
import { IconDots } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { DataPageTypes } from "$/models/DataPage/DataPageType/DataPageType";
import { usePlatformInfo } from "@/hooks/usePlatformInfo/usePlatformInfo";
import { getLabelFromDataPageType } from "@/views/DataPageView/pageTypes/getLabelFromDataPageType/getLabelFromDataPageType";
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
export function DataPageRowMenu(props: Readonly<Props>): ReactNode {
  const { row, workspaceSlug, pageType, isChangingType, onChangeType } = props;
  const { i18n, t } = useLingui();
  const [isOpen, setIsOpen] = useState(false);
  const [isTypeMenuOpen, setIsTypeMenuOpen] = useState(false);
  const { canEdit, canCopy, isChecking, isUnavailable } = useCanEditDataPage({
    row,
    isOpen,
  });
  const { copyDataPage, isCopying } = useCopyDataPageAction();
  const platform = usePlatformInfo();
  const title = row.title || t`Untitled page`;
  const actionsDisabled = isChecking || isUnavailable;
  const loader = isChecking ? <Loader size={14} /> : null;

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
      <Menu.Target>
        <ActionIcon
          aria-label={t`More for ${title}`}
          color="neutral"
          size={28}
          variant="subtle"
          loading={isCopying}
        >
          <IconDots size={16} aria-hidden="true" />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item
          renderRoot={(linkProps) => (
            <Link
              {...linkProps}
              to="/$workspaceSlug/dashboards/preview/$dataPageId"
              params={{ workspaceSlug, dataPageId: row.dataPage.id }}
            />
          )}
        >
          <Trans>Open</Trans>
        </Menu.Item>
        {platform === "web" && (canCopy || actionsDisabled) ? (
          <Menu.Item
            disabled={actionsDisabled}
            leftSection={loader}
            onClick={() => copyDataPage(row.dataPage)}
          >
            <Trans>Make a copy</Trans>
          </Menu.Item>
        ) : null}
        {actionsDisabled || isChangingType ? (
          <Menu.Item disabled leftSection={loader}>
            <Trans>Change type</Trans>
          </Menu.Item>
        ) : canEdit ? (
          <Menu.Sub
            position="left-start"
            opened={isTypeMenuOpen}
            onChange={setIsTypeMenuOpen}
          >
            <Menu.Sub.Target>
              <Menu.Sub.Item onClick={() => setIsTypeMenuOpen(true)}>
                <Trans>Change type</Trans>
              </Menu.Sub.Item>
            </Menu.Sub.Target>
            <Menu.Sub.Dropdown>
              {DataPageTypes.map((type) => (
                <Menu.RadioItem
                  key={type}
                  value={type}
                  checked={type === pageType}
                  closeMenuOnClick
                  onChange={() => onChangeType(type)}
                >
                  {i18n._(getLabelFromDataPageType(type))}
                </Menu.RadioItem>
              ))}
            </Menu.Sub.Dropdown>
          </Menu.Sub>
        ) : null}
        {isUnavailable ? (
          <Menu.Label>
            <Trans>Needs a connection</Trans>
          </Menu.Label>
        ) : !isChecking && !canEdit ? (
          <Menu.Label>
            <Trans>You can view this page, not change it</Trans>
          </Menu.Label>
        ) : null}
      </Menu.Dropdown>
    </Menu>
  );
}
