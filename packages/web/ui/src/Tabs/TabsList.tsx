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
export function TabsList<TabId extends string>(
  props: Props<TabId>,
): JSX.Element {
  return (
    <MantineTabs.List
      mb={props.isFloating ? undefined : "xs"}
      ref={props.setTabListRef}
      pos="relative"
      className={clsx(
        props.isFloating && classes.list,
        props.listRightSection !== undefined && classes.listWithRightSection,
        props.listClassName,
      )}
      style={props.isFloating ? undefined : UNDERLINE_LIST_STYLE}
    >
      {props.tabIds.map((tabId) => {
        return (
          <TabsHeaderItem
            key={tabId}
            tabId={tabId}
            isActive={props.currentTab === tabId}
            isFloating={props.isFloating}
            isSmall={props.isSmall}
            renderTabHeader={props.renderTabHeader}
            tabRef={props.tabItemRefCallbacks[tabId]}
          />
        );
      })}
      {props.withActiveIndicator ? (
        <TabsActiveIndicator
          indicatorRemountKey={props.indicatorRemountKey}
          target={props.tabItemRefs[props.currentTab]}
          parent={props.tabListRef}
          isFloating={props.isFloating}
        />
      ) : null}
      {props.listRightSection !== undefined ? (
        <div className={classes.listRightSection}>{props.listRightSection}</div>
      ) : null}
    </MantineTabs.List>
  );
}
