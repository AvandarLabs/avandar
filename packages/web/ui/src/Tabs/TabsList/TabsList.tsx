import { Tabs as MantineTabs } from "@mantine/core";
import { clsx } from "clsx";
import classes from "../Tabs.module.css";
import { TabsActiveIndicator } from "../TabsActiveIndicator";
import { TabsHeaderList } from "./TabsHeaderList";
import type { TabHeaderRenderer } from "../TabsHeaderItem";
import type { TabItemRefsState } from "../useTabItemRefs";
import type { ReactNode } from "react";

const UNDERLINE_LIST_STYLE = {
  borderBottom: "2px solid var(--mantine-color-neutral-palette-1)",
};

type Props<TabId extends string> = {
  tabIds: readonly [TabId, ...TabId[]];
  renderTabHeader: TabHeaderRenderer<TabId>;
  isFloating: boolean;
  isSmall: boolean;
  listClassName?: string;
  listRightSection?: ReactNode;
  withActiveIndicator: boolean;
  indicatorRemountKey: number;
  tabState: TabItemRefsState<TabId>;
};

/** Renders the tab list strip, active floating indicator, and right section. */
export function TabsList<TabId extends string>({
  tabIds,
  renderTabHeader,
  isFloating,
  isSmall,
  listClassName,
  listRightSection,
  withActiveIndicator,
  indicatorRemountKey,
  tabState,
}: Readonly<Props<TabId>>): JSX.Element {
  const hasRightSection = listRightSection !== undefined;
  return (
    <MantineTabs.List
      mb={isFloating ? undefined : "xs"}
      ref={tabState.setTabListRef}
      pos="relative"
      className={clsx(
        isFloating && classes.list,
        hasRightSection && classes.listWithRightSection,
        listClassName,
      )}
      style={isFloating ? undefined : UNDERLINE_LIST_STYLE}
    >
      <TabsHeaderList
        tabIds={tabIds}
        isFloating={isFloating}
        isSmall={isSmall}
        renderTabHeader={renderTabHeader}
        tabState={tabState}
      />
      {withActiveIndicator ? (
        <TabsActiveIndicator
          indicatorRemountKey={indicatorRemountKey}
          target={tabState.tabItemRefs[tabState.currentTab]}
          parent={tabState.tabListRef}
          isFloating={isFloating}
        />
      ) : null}
      {hasRightSection ? (
        <div className={classes.listRightSection}>{listRightSection}</div>
      ) : null}
    </MantineTabs.List>
  );
}
