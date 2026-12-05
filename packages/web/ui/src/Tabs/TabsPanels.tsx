import { Tabs as MantineTabs } from "@mantine/core";
import type { ReactNode } from "react";

/**
 * Renders each tab panel's content, either as a lookup record of callbacks
 * keyed by tab id or as a single callback receiving the tab id.
 */
export type TabPanelRenderer<TabId extends string> =
  | { [K in TabId]: (tabId: K) => ReactNode }
  | ((tabId: TabId) => ReactNode);

type Props<TabId extends string> = {
  panelItems: ReadonlyArray<{ tabId: TabId; content: ReactNode }>;
  wrapPanels?: (panels: ReactNode) => ReactNode;
};

/** Renders pre-built tab panels, optionally wrapped inside host chrome. */
export function TabsPanels<TabId extends string>({
  panelItems,
  wrapPanels,
}: Props<TabId>): JSX.Element {
  const panels = panelItems.map(({ tabId, content }) => {
    return (
      <MantineTabs.Panel key={tabId} value={tabId}>
        {content}
      </MantineTabs.Panel>
    );
  });

  return <>{wrapPanels !== undefined ? wrapPanels(panels) : panels}</>;
}
