import { makeObject } from "@avandar/utils";
import { useMemo, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

/** Active tab selection and DOM ref bindings used by `Tabs` and `TabsList`. */
export type TabItemRefsState<TabId extends string> = {
  currentTab: TabId;
  onSelectTab: (selectedValue: string | null) => void;
  tabListRef: HTMLDivElement | null;
  setTabListRef: (node: HTMLDivElement | null) => void;
  tabItemRefs: Record<TabId, HTMLButtonElement | null>;
  tabItemRefCallbacks: Record<TabId, (node: HTMLButtonElement | null) => void>;
};

function _buildTabItemRefCallbacks<TabId extends string>({
  tabIds,
  setTabItemRefs,
}: {
  tabIds: readonly [TabId, ...TabId[]];
  setTabItemRefs: Dispatch<
    SetStateAction<Record<TabId, HTMLButtonElement | null>>
  >;
}): Record<TabId, (node: HTMLButtonElement | null) => void> {
  return Object.fromEntries(
    tabIds.map((tabItemId) => {
      return [
        tabItemId,
        (node: HTMLButtonElement | null) => {
          setTabItemRefs((currentRefs) => {
            return currentRefs[tabItemId] === node
              ? currentRefs
              : { ...currentRefs, [tabItemId]: node };
          });
        },
      ];
    }),
  ) as Record<TabId, (node: HTMLButtonElement | null) => void>;
}

/** Tracks active tab selection and DOM refs for the floating indicator. */
export function useTabItemRefs<TabId extends string>(
  tabIds: readonly [TabId, ...TabId[]],
  value?: TabId,
  onTabChange?: (tabId: TabId) => void,
): TabItemRefsState<TabId> {
  const [internalTab, setInternalTab] = useState<TabId>(tabIds[0]!);
  const isControlled = value !== undefined;
  const currentTab = isControlled ? value : internalTab;
  const [tabListRef, setTabListRef] = useState<HTMLDivElement | null>(null);
  const [tabItemRefs, setTabItemRefs] = useState<
    Record<TabId, HTMLButtonElement | null>
  >(() => {
    return makeObject(tabIds, { defaultValue: null });
  });

  const tabItemRefCallbacks = useMemo(() => {
    return _buildTabItemRefCallbacks({ tabIds, setTabItemRefs });
  }, [tabIds]);

  const onSelectTab = (selectedValue: string | null): void => {
    const nextTabId = selectedValue as TabId;
    if (!isControlled) {
      setInternalTab(nextTabId);
    }
    onTabChange?.(nextTabId);
  };

  return {
    currentTab,
    onSelectTab,
    tabListRef,
    setTabListRef,
    tabItemRefs,
    tabItemRefCallbacks,
  };
}
