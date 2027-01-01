import { Trans, useLingui } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import { DataPageTypes } from "$/models/DataPage/DataPageType/DataPageType";
import { getLabelFromDataPageType } from "@/views/DataPageView/pageTypes/getLabelFromDataPageType/getLabelFromDataPageType";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { ReactNode } from "react";

type Props = {
  opened: boolean;
  onOpenChange: (opened: boolean) => void;
  pageType: DataPageType;
  onChangeType: (pageType: DataPageType) => void;
};

/** Shows the available page types and marks the current page type. */
export function DataPageTypeSubmenu({
  opened,
  onOpenChange,
  pageType,
  onChangeType,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  return (
    <Menu.Sub opened={opened} onChange={onOpenChange}>
      <Menu.Sub.Target>
        <Menu.Sub.Item
          onClick={() => {
            return onOpenChange(true);
          }}
        >
          <Trans>Change type</Trans>
        </Menu.Sub.Item>
      </Menu.Sub.Target>
      <Menu.Sub.Dropdown>
        {DataPageTypes.map((type) => {
          return (
            <Menu.RadioItem
              key={type}
              value={type}
              checked={type === pageType}
              closeMenuOnClick
              onChange={() => {
                return onChangeType(type);
              }}
            >
              {i18n._(getLabelFromDataPageType(type))}
            </Menu.RadioItem>
          );
        })}
      </Menu.Sub.Dropdown>
    </Menu.Sub>
  );
}
