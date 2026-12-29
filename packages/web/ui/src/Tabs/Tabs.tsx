import { Tabs as MantineTabs } from "@mantine/core";
import { TabsList } from "./TabsList/TabsList";
import { TabsPanels } from "./TabsPanels";
import { useTabItemRefs } from "./useTabItemRefs";
import type { TabHeaderRenderer } from "./TabsHeaderItem";
import type { TabPanelRenderer } from "./TabsPanels";
import type { TabsProps as MantineTabsProps } from "@mantine/core";
import type { ReactNode } from "react";

/** Public type for tabs indicator variant. */
export type TabsIndicatorVariant = "underline" | "floating";

/**
 * Scale of the tab controls. `sm` tightens each tab's padding and label type,
 * which also shrinks the floating indicator, since the indicator measures
 * itself against the active tab.
 */
export type TabsSize = "sm" | "md";

type Props<TabId extends string> = {
  /** Tab labels to render. This array cannot be empty. */
  tabIds: readonly [TabId, ...TabId[]];
  renderTabHeader: TabHeaderRenderer<TabId>;
  renderTabPanel: TabPanelRenderer<TabId>;

  /**
   * Visual style for the `FloatingIndicator` behind the active tab.
   * - `underline`: bottom border on the list + accent line under the tab.
   * - `floating`: pill background, border, and shadow (Mantine demo style).
   */
  indicatorVariant?: TabsIndicatorVariant;

  /** Scale of the tab controls. Defaults to `md`. */
  size?: TabsSize;

  /**
   * Controlled active tab id. When provided together with `onTabChange`,
   * the parent owns selection state (used when the tab is mirrored to the
   * URL so it can survive a refresh).
   */
  value?: TabId;

  /**
   * Fires when the user activates a different tab. Required only when
   * `value` is provided.
   */
  onTabChange?: (tabId: TabId) => void;

  /**
   * When this value changes, the floating indicator remounts and remeasures
   * against the active tab (e.g. after a parent modal open animation).
   */
  indicatorRemountKey?: number;

  /**
   * Content rendered on the trailing edge of the tab list row, beside the
   * tabs. For hosts whose tab strip doubles as a toolbar, such as a drawer
   * rail that carries controls scoped to the active tab.
   */
  listRightSection?: ReactNode;

  /**
   * Whether to render the indicator that marks the active tab. Set false when
   * no tab is currently showing its panel, so the strip does not advertise a
   * selection visually.
   *
   * This is the visual affordance only: the active tab keeps `aria-selected`,
   * so a host that hides its panels stays responsible for telling assistive
   * tech, usually via `aria-expanded` and `aria-controls` on whatever control
   * reveals them.
   */
  withActiveIndicator?: boolean;

  /**
   * Wraps the rendered panels in host chrome. The wrapper is rendered once
   * around all panels rather than per panel, so a host can put a single
   * long-lived element (a collapsible region, a scroll container) around them
   * and keep it mounted across tab changes.
   *
   * Supply it either always or never for a given mounted instance: adding or
   * removing it changes the children's shape and so remounts every panel,
   * which is the outcome the single wrapper exists to avoid.
   */
  wrapPanels?: (panels: ReactNode) => ReactNode;
} & Omit<MantineTabsProps, "variant" | "children" | "value" | "onChange">;

function _buildTabPanelItems<TabId extends string>({
  tabIds,
  renderTabPanel,
}: {
  tabIds: readonly [TabId, ...TabId[]];
  renderTabPanel: TabPanelRenderer<TabId>;
}): Array<{ tabId: TabId; content: ReactNode }> {
  return tabIds.map((tabId) => {
    const content =
      typeof renderTabPanel === "function"
        ? renderTabPanel(tabId)
        : renderTabPanel[tabId](tabId);
    return { tabId, content };
  });
}

/**
 * A wrapper around Mantine Tabs that provides a consistent interface for
 * rendering tab headers and panels with an animated floating indicator.
 */
export function Tabs<TabId extends string>({
  tabIds,
  renderTabHeader,
  renderTabPanel,
  indicatorVariant = "floating",
  size = "md",
  value,
  onTabChange,
  indicatorRemountKey = 0,
  listRightSection,
  withActiveIndicator = true,
  wrapPanels,
  classNames: tabsClassNames,
  ...restProps
}: Props<TabId>): JSX.Element {
  const tabState = useTabItemRefs(tabIds, value, onTabChange);
  // Evaluate panel renderers before headers and `wrapPanels` to preserve order.
  const panelItems = _buildTabPanelItems({ tabIds, renderTabPanel });

  return (
    <MantineTabs
      variant="none"
      classNames={tabsClassNames}
      value={tabState.currentTab}
      onChange={tabState.onSelectTab}
      {...restProps}
    >
      <TabsList
        tabIds={tabIds}
        renderTabHeader={renderTabHeader}
        isFloating={indicatorVariant === "floating"}
        isSmall={size === "sm"}
        listClassName={
          typeof tabsClassNames === "function"
            ? undefined
            : tabsClassNames?.list
        }
        listRightSection={listRightSection}
        withActiveIndicator={withActiveIndicator}
        indicatorRemountKey={indicatorRemountKey}
        tabState={tabState}
      />
      <TabsPanels panelItems={panelItems} wrapPanels={wrapPanels} />
    </MantineTabs>
  );
}
