import { Tabs as MantineTabs } from "@mantine/core";
import type { ReactNode } from "react";

export type TabPanelRenderer<TabId extends string> =
  | { [K in TabId]: (tabId: K) => ReactNode }
  | ((tabId: TabId) => ReactNode);

type Props<TabId extends string> = {
  tabIds: readonly [TabId, ...TabId[]];
  renderTabPanel: TabPanelRenderer<TabId>;
  wrapPanels?: (panels: ReactNode) => ReactNode;
};

/** Renders all tab panels, optionally wrapped inside host chrome. */
export function TabsPanels<TabId extends string>({
  tabIds,
  renderTabPanel,
  wrapPanels,
}: Props<TabId>): JSX.Element {
  const panels = tabIds.map((tabId) => {
    const content =
      typeof renderTabPanel === "function"
        ? renderTabPanel(tabId)
        : renderTabPanel[tabId](tabId);
    return (
      <MantineTabs.Panel key={tabId} value={tabId}>
        {content}
      </MantineTabs.Panel>
    );
  });

  return <>{wrapPanels !== undefined ? wrapPanels(panels) : panels}</>;
}
