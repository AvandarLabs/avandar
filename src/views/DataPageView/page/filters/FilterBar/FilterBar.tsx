import { useCallback, useEffect, useState } from "react";
import { FilterBarFrame } from "./FilterBarFrame";
import { FilterBarItems } from "./FilterBarItems";
import { useAnnouncement } from "./useAnnouncement";
import type { FilterBarProps } from "./FilterBar.types";
import type { ReactNode } from "react";

function _isOutside(event: Event): boolean {
  return (
    event.target instanceof Node &&
    event.target.isConnected &&
    !event.composedPath().some((target) => {
      return (
        target instanceof Element &&
        target.matches("[data-page-filter-bar], [data-filter-popover]")
      );
    })
  );
}

function useFoldOnLeave(onLeave: (() => void) | undefined): void {
  useEffect(
    function foldOnLeave() {
      if (!onLeave) {
        return;
      }
      return _listenForFoldOnLeave(onLeave);
    },
    [onLeave],
  );
}

function _listenForFoldOnLeave(onLeave: () => void): () => void {
  let keyboard = true;
  let pendingTab = false;
  const onPointerDown = () => {
    keyboard = false;
    pendingTab = false;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    pendingTab = event.key === "Tab";
    if (event.key === "Tab") {
      keyboard = true;
    }
  };
  const onLeaveEvent = (event: Event) => {
    if ((event.type === "click" || keyboard) && _isOutside(event)) {
      onLeave();
    }
    if (event.type === "focusin") {
      pendingTab = false;
    }
  };
  const onWindowBlur = () => {
    if (pendingTab) {
      onLeave();
    }
  };
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("focusin", onLeaveEvent, true);
  document.addEventListener("click", onLeaveEvent);
  window.addEventListener("blur", onWindowBlur);
  return () => {
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("focusin", onLeaveEvent, true);
    document.removeEventListener("click", onLeaveEvent);
    window.removeEventListener("blur", onWindowBlur);
  };
}

/**
 * The filters under a page's title, which stay in sight while it scrolls. The
 * editor and published pages both use it.
 */
export function FilterBar({
  filters,
  choices,
  editing,
  maxLines,
  countUnfollowed,
  ...itemsProps
}: FilterBarProps): ReactNode {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const onLeave = useCallback(() => {
    setIsFocused(false);
    setIsExpanded(false);
  }, []);
  useFoldOnLeave(isExpanded || isFocused ? onLeave : undefined);
  const { announcement, announceChoice, announceReset } = useAnnouncement({
    filters,
    choices,
    countUnfollowed,
  });
  const hasFilters = filters.length > 0;
  const canAdd = !!editing && editing.getSources().datasetIds.length > 0;
  if (!hasFilters && !canAdd && !itemsProps.reset) {
    return null;
  }
  return (
    <FilterBarFrame
      hasFilters={hasFilters}
      isLimited={!!maxLines && !isExpanded}
      announcement={announcement}
      onFocusChange={maxLines ? setIsFocused : undefined}
    >
      <FilterBarItems
        {...itemsProps}
        {...{ filters, choices, editing, maxLines, countUnfollowed }}
        canAdd={canAdd}
        isExpanded={isExpanded}
        isFocused={isFocused}
        onExpand={setIsExpanded.bind(null, true)}
        announceChoice={announceChoice}
        announceReset={announceReset}
      />
    </FilterBarFrame>
  );
}
