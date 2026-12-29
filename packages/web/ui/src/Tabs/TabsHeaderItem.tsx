import { Tabs as MantineTabs, Text } from "@mantine/core";
import { clsx } from "clsx";
import classes from "./Tabs.module.css";
import type { ReactNode } from "react";

/**
 * Renders each tab trigger's label, either as a lookup record of nodes or
 * callbacks keyed by tab id, or as a single callback receiving the tab id.
 */
export type TabHeaderRenderer<TabId extends string> =
  | {
      [K in TabId]: ((tabId: K) => ReactNode) | ReactNode;
    }
  | ((tabId: TabId) => ReactNode);

type Props<TabId extends string> = {
  tabId: TabId;
  isActive: boolean;
  isFloating: boolean;
  isSmall: boolean;
  renderTabHeader: TabHeaderRenderer<TabId>;
  tabRef: (node: HTMLButtonElement | null) => void;
};

function _getTabHeaderNode<TabId extends string>({
  renderTabHeader,
  tabId,
}: {
  renderTabHeader: TabHeaderRenderer<TabId>;
  tabId: TabId;
}): ReactNode {
  if (typeof renderTabHeader === "function") {
    return renderTabHeader(tabId);
  }
  const entry = renderTabHeader[tabId];
  return typeof entry === "function" ? entry(tabId) : entry;
}

/** Renders an individual tab trigger button with indicator-aware styling. */
export function TabsHeaderItem<TabId extends string>({
  tabId,
  isActive,
  isFloating,
  isSmall,
  renderTabHeader,
  tabRef,
}: Props<TabId>): JSX.Element {
  return (
    <MantineTabs.Tab
      value={tabId}
      ref={tabRef}
      className={clsx(isFloating && classes.tab, isSmall && classes.tabSm)}
    >
      <Text span size={isSmall ? "xs" : undefined} fw={isActive ? 500 : 400}>
        {_getTabHeaderNode({ renderTabHeader, tabId })}
      </Text>
    </MantineTabs.Tab>
  );
}
