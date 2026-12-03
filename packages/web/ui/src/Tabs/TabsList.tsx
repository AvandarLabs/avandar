import { Tabs as MantineTabs } from "@mantine/core";
import { clsx } from "clsx";
import classes from "./Tabs.module.css";
import { TabsActiveIndicator } from "./TabsActiveIndicator";
import { TabsHeaderItem } from "./TabsHeaderItem";
import type { TabHeaderRenderer } from "./TabsHeaderItem";
import type { ReactNode } from "react";

const UNDERLINE_LIST_STYLE = {
  borderBottom: "2px solid var(--mantine-color-neutral-1)",
};

type Props<TabId extends string> = {
  tabIds: readonly [TabId, ...TabId[]];
  currentTab: TabId;
  renderTabHeader: TabHeaderRenderer<TabId>;
  isFloating: boolean;
  isSmall: boolean;
  listClassName?: string;
  listRightSection?: ReactNode;
  withActiveIndicator: boolean;
  indicatorRemountKey: number;
  tabListRef: HTMLDivElement | null;
  setTabListRef: (node: HTMLDivElement | null) => void;
  tabItemRefs: Record<TabId, HTMLButtonElement | null>;
  tabItemRefCallbacks: Record<TabId, (node: HTMLButtonElement | null) => void>;
};

/** Renders the tab list strip, active floating indicator, and right section. */
export function TabsList<TabId extends string>({
  tabIds,
  currentTab,
  renderTabHeader,
  isFloating,
  isSmall,
  listClassName,
  listRightSection,
  withActiveIndicator,
  indicatorRemountKey,
  tabListRef,
  setTabListRef,
  tabItemRefs,
  tabItemRefCallbacks,
}: Props<TabId>): JSX.Element {
  return (
    <MantineTabs.List
      mb={isFloating ? undefined : "xs"}
      ref={setTabListRef}
      pos="relative"
      className={clsx(
        isFloating && classes.list,
        listRightSection !== undefined && classes.listWithRightSection,
        listClassName,
      )}
      style={isFloating ? undefined : UNDERLINE_LIST_STYLE}
    >
      {tabIds.map((tabId) => {
        return (
          <TabsHeaderItem
            key={tabId}
            tabId={tabId}
            isActive={currentTab === tabId}
            isFloating={isFloating}
            isSmall={isSmall}
            renderTabHeader={renderTabHeader}
            tabRef={tabItemRefCallbacks[tabId]}
          />
        );
      })}
      {withActiveIndicator ? (
        <TabsActiveIndicator
          indicatorRemountKey={indicatorRemountKey}
          target={tabItemRefs[currentTab]}
          parent={tabListRef}
          isFloating={isFloating}
        />
      ) : null}
      {listRightSection !== undefined ? (
        <div className={classes.listRightSection}>{listRightSection}</div>
      ) : null}
    </MantineTabs.List>
  );
}
