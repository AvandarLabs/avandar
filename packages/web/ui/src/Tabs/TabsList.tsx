import { Tabs as MantineTabs } from "@mantine/core";
import { clsx } from "clsx";
import classes from "./Tabs.module.css";
import { TabsActiveIndicator } from "./TabsActiveIndicator";
import { TabsHeaderItem } from "./TabsHeaderItem";
import type { TabHeaderRenderer } from "./TabsHeaderItem";
import type { TabItemRefsState } from "./useTabItemRefs";
import type { TabsProps as MantineTabsProps } from "@mantine/core";
import type { ReactNode } from "react";

const UNDERLINE_LIST_STYLE = {
  borderBottom: "2px solid var(--mantine-color-neutral-1)",
};

type Props<TabId extends string> = {
  tabIds: readonly [TabId, ...TabId[]];
  renderTabHeader: TabHeaderRenderer<TabId>;
  isFloating: boolean;
  isSmall: boolean;
  tabsClassNames?: MantineTabsProps["classNames"];
  listRightSection?: ReactNode;
  withActiveIndicator: boolean;
  indicatorRemountKey: number;
  tabState: TabItemRefsState<TabId>;
};

function _getListClassName<TabId extends string>(
  props: Readonly<Props<TabId>>,
): string {
  const listClassName =
    typeof props.tabsClassNames === "function"
      ? undefined
      : props.tabsClassNames?.list;
  return clsx(
    props.isFloating && classes.list,
    props.listRightSection !== undefined && classes.listWithRightSection,
    listClassName,
  );
}

/** Renders the tab list strip, active floating indicator, and right section. */
export function TabsList<TabId extends string>(
  props: Readonly<Props<TabId>>,
): JSX.Element {
  const { isFloating, listRightSection, tabState } = props;

  return (
    <MantineTabs.List
      mb={isFloating ? undefined : "xs"}
      ref={tabState.setTabListRef}
      pos="relative"
      className={_getListClassName(props)}
      style={isFloating ? undefined : UNDERLINE_LIST_STYLE}
    >
      {props.tabIds.map((tabId) => {
        return (
          <TabsHeaderItem
            key={tabId}
            tabId={tabId}
            isActive={tabState.currentTab === tabId}
            isFloating={isFloating}
            isSmall={props.isSmall}
            renderTabHeader={props.renderTabHeader}
            tabRef={tabState.tabItemRefCallbacks[tabId]}
          />
        );
      })}
      {props.withActiveIndicator ? (
        <TabsActiveIndicator
          indicatorRemountKey={props.indicatorRemountKey}
          target={tabState.tabItemRefs[tabState.currentTab]}
          parent={tabState.tabListRef}
          isFloating={isFloating}
        />
      ) : null}
      {listRightSection !== undefined ? (
        <div className={classes.listRightSection}>{listRightSection}</div>
      ) : null}
    </MantineTabs.List>
  );
}
