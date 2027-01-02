import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef, useState } from "react";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { Virtualizer } from "@tanstack/react-virtual";
import type { KeyboardEvent, RefObject } from "react";

/** A first guess at a row's height, corrected once the row is measured. */
const ESTIMATED_ROW_HEIGHT_PX = 60;

/** Where an arrow, Home, or End key moves the active row, if anywhere. */
function _getNextActiveIndex(options: {
  key: string;
  activeIndex: number;
  numRows: number;
}): number | undefined {
  const lastIndex = options.numRows - 1;
  switch (options.key) {
    case "ArrowDown":
      return Math.min(options.activeIndex + 1, lastIndex);
    case "ArrowUp":
      return Math.max(options.activeIndex - 1, 0);
    case "Home":
      return 0;
    case "End":
      return lastIndex;
    default:
      return undefined;
  }
}

type UseCatalogListingListVirtualizerInput = {
  displayedListings: readonly DataCatalogListing.SearchResult[];
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
  onSelect: (id: DataCatalogListing.Id) => void;
};

type UseCatalogListingListVirtualizerResult = {
  scrollerRef: RefObject<HTMLDivElement | null>;
  rowVirtualizer: Virtualizer<HTMLDivElement, Element>;
  clampedActiveIndex: number;
  activeListing: DataCatalogListing.SearchResult | undefined;
  setActiveIndex: (index: number) => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
};

type UseLoadMoreOnScrollEndOptions = {
  lastRenderedIndex: number | undefined;
  numListings: number;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
};

function useLoadMoreOnScrollEnd(options: UseLoadMoreOnScrollEndOptions): void {
  const {
    lastRenderedIndex,
    numListings,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = options;
  useEffect(
    function fetchMoreListings() {
      if (
        lastRenderedIndex !== undefined &&
        lastRenderedIndex >= numListings - 1 &&
        hasNextPage &&
        !isFetchingNextPage
      ) {
        fetchNextPage();
      }
    },
    [
      lastRenderedIndex,
      numListings,
      hasNextPage,
      isFetchingNextPage,
      fetchNextPage,
    ],
  );
}

type CreateListboxKeyDownHandlerOptions = {
  activeListing: DataCatalogListing.SearchResult | undefined;
  clampedActiveIndex: number;
  numRows: number;
  onSelect: (id: DataCatalogListing.Id) => void;
  setActiveIndex: (index: number) => void;
  scrollToIndex: (index: number) => void;
};

function _createListboxKeyDownHandler(
  options: CreateListboxKeyDownHandlerOptions,
): (event: KeyboardEvent<HTMLDivElement>) => void {
  return (event) => {
    if ((event.key === "Enter" || event.key === " ") && options.activeListing) {
      event.preventDefault();
      options.onSelect(options.activeListing.id);
      return;
    }
    const nextActiveIndex = _getNextActiveIndex({
      key: event.key,
      activeIndex: options.clampedActiveIndex,
      numRows: options.numRows,
    });
    if (nextActiveIndex !== undefined) {
      event.preventDefault();
      options.setActiveIndex(nextActiveIndex);
      options.scrollToIndex(nextActiveIndex);
    }
  };
}

/** Manages row virtualization, infinite scroll, and keyboard navigation. */
export function useCatalogListingListVirtualizer(
  input: UseCatalogListingListVirtualizerInput,
): UseCatalogListingListVirtualizerResult {
  const { displayedListings } = input;
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const clampedActiveIndex = Math.min(
    activeIndex,
    Math.max(displayedListings.length - 1, 0),
  );
  const activeListing = displayedListings[clampedActiveIndex];
  const rowVirtualizer = useVirtualizer({
    count: displayedListings.length,
    getScrollElement: () => {
      return scrollerRef.current;
    },
    estimateSize: () => {
      return ESTIMATED_ROW_HEIGHT_PX;
    },
    overscan: 8,
  });

  useLoadMoreOnScrollEnd({
    ...input,
    lastRenderedIndex: rowVirtualizer.getVirtualItems().at(-1)?.index,
    numListings: displayedListings.length,
  });

  const onKeyDown = _createListboxKeyDownHandler({
    activeListing,
    clampedActiveIndex,
    numRows: displayedListings.length,
    onSelect: input.onSelect,
    setActiveIndex,
    scrollToIndex: (index) => {
      rowVirtualizer.scrollToIndex(index);
    },
  });

  return {
    scrollerRef,
    rowVirtualizer,
    clampedActiveIndex,
    activeListing,
    setActiveIndex,
    onKeyDown,
  };
}
