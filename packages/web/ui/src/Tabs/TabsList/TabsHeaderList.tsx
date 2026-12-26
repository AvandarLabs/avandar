import { TabsHeaderItem } from "../TabsHeaderItem";
import type { TabHeaderRenderer } from "../TabsHeaderItem";
import type { TabItemRefsState } from "../useTabItemRefs";

type Props<TabId extends string> = {
  tabIds: readonly [TabId, ...TabId[]];
  isFloating: boolean;
  isSmall: boolean;
  renderTabHeader: TabHeaderRenderer<TabId>;
  tabState: TabItemRefsState<TabId>;
};

/** Renders the ordered tab header buttons inside `TabsList`. */
export function TabsHeaderList<TabId extends string>({
  tabIds,
  isFloating,
  isSmall,
  renderTabHeader,
  tabState,
}: Readonly<Props<TabId>>): JSX.Element {
  return (
    <>
      {tabIds.map((tabId) => {
        return (
          <TabsHeaderItem
            key={tabId}
            tabId={tabId}
            isActive={tabState.currentTab === tabId}
            isFloating={isFloating}
            isSmall={isSmall}
            renderTabHeader={renderTabHeader}
            tabRef={tabState.tabItemRefCallbacks[tabId]}
          />
        );
      })}
    </>
  );
}
