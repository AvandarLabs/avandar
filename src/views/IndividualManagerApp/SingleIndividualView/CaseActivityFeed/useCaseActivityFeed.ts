import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ActivityEventClient } from "@/clients/activity/ActivityEventClient";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import type { ActivityEvent } from "$/models/activity/ActivityEvent/ActivityEvent";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type {
  ActivityFeedCursor,
  ActivityFeedEntry,
  ActivityFeedPage,
} from "@/clients/activity/ActivityEventClient";
import type {
  InfiniteData,
  QueryKey,
  UseInfiniteQueryResult,
} from "@tanstack/react-query";
import type { Dispatch, SetStateAction } from "react";

const PAGE_SIZE = 50;

/** How many pages, the first included, to load looking for a linked comment. */
const MAX_PAGES_FOR_LINKED_COMMENT = 10;

/** The cached shape of a case's feed. */
export type CaseActivityFeedData = InfiniteData<
  ActivityFeedPage,
  ActivityFeedCursor | undefined
>;

/** A case's loaded feed and the controls to load more of it. */
export type CaseActivityFeedState = {
  /** Every loaded entry, oldest first. */
  entries: ActivityFeedEntry[];
  isLoading: boolean;
  /** The first page failed, so there is nothing to show. */
  isLoadError: boolean;
  hasEarlier: boolean;
  isLoadingEarlier: boolean;
  /** The last request for an earlier page failed; the loaded ones stay. */
  hasEarlierError: boolean;
  /** True while earlier pages are still being loaded to find the link. */
  isSeekingLinkedComment: boolean;
  pageCount: number;
  loadEarlier: () => void;
  /** Loads the first page again after it failed. */
  retry: () => void;
  isRetrying: boolean;
};

type SeekState = {
  seekKey: string;
  attemptCount: number;
  isInFlight: boolean;
};

/**
 * The query key prefix of one case's feed. Mutations invalidate and patch
 * only the queries under it.
 */
export function buildCaseActivityFeedQueryKey(
  individualId: Individual.Id,
): QueryKey {
  return [
    ActivityEventClient.getClientName(),
    "caseActivityFeed",
    individualId,
  ];
}

/** The cursor that continues before a page, or none when it was the last. */
function _buildCursorFromPage(
  page: ActivityFeedPage,
): ActivityFeedCursor | undefined {
  const oldestEntry = page.entries[0];
  if (!page.hasMore || !oldestEntry) {
    return undefined;
  }
  return {
    occurredAt: oldestEntry.occurredAt,
    recordedAt: oldestEntry.recordedAt,
    id: oldestEntry.id,
  };
}

/** Every loaded entry, oldest first; pages are cached newest first. */
function _getEntriesFromData(
  data: { pages: readonly ActivityFeedPage[] } | undefined,
): ActivityFeedEntry[] {
  return [...(data?.pages ?? [])].reverse().flatMap((page) => {
    return page.entries;
  });
}

/** Whether the linked comment, if there is one, is among the entries. */
function _hasLinkedComment({
  entries,
  linkedCommentId,
}: {
  entries: readonly ActivityFeedEntry[];
  linkedCommentId: string | undefined;
}): boolean {
  return (
    linkedCommentId === undefined ||
    entries.some((entry) => {
      return entry.commentId === linkedCommentId;
    })
  );
}

function _createSeekState(seekKey: string): SeekState {
  return { seekKey, attemptCount: 0, isInFlight: false };
}

function _finishInFlightSeek({
  previousState,
  seekKey,
}: Readonly<{
  previousState: Readonly<SeekState>;
  seekKey: string;
}>): SeekState {
  return previousState.seekKey === seekKey
    ? { ...previousState, isInFlight: false }
    : previousState;
}

function useResettableSeekState(seekKey: string): {
  currentSeek: SeekState;
  setSeekState: Dispatch<SetStateAction<SeekState>>;
} {
  const [seekState, setSeekState] = useState<SeekState>(() => {
    return _createSeekState(seekKey);
  });
  const currentSeek =
    seekState.seekKey === seekKey ? seekState : _createSeekState(seekKey);
  return { currentSeek, setSeekState };
}

/**
 * Loads earlier pages one at a time while `canSeek` holds, at most
 * `MAX_PAGES_FOR_LINKED_COMMENT - 1` times per `seekKey`. Returns whether it
 * is still seeking.
 */
function useSeekLinkedComment(
  options: Readonly<{
    seekKey: string;
    canSeek: boolean;
    isFetchingNextPage: boolean;
    fetchNextPage: () => Promise<unknown>;
  }>,
): boolean {
  const { seekKey, canSeek, isFetchingNextPage, fetchNextPage } = options;
  const { currentSeek, setSeekState } = useResettableSeekState(seekKey);
  const isSeeking =
    canSeek && currentSeek.attemptCount < MAX_PAGES_FOR_LINKED_COMMENT - 1;

  useEffect(
    function seekNextFeedPage() {
      if (!isSeeking || currentSeek.isInFlight || isFetchingNextPage) {
        return;
      }
      setSeekState({
        seekKey,
        attemptCount: currentSeek.attemptCount + 1,
        isInFlight: true,
      });
      void fetchNextPage().finally(() => {
        setSeekState((previousState) => {
          return _finishInFlightSeek({ previousState, seekKey });
        });
      });
    },
    [
      isSeeking,
      currentSeek.isInFlight,
      currentSeek.attemptCount,
      isFetchingNextPage,
      seekKey,
      fetchNextPage,
      setSeekState,
    ],
  );

  return isSeeking || currentSeek.isInFlight;
}

function useCaseActivityInfiniteQuery({
  individualId,
  kinds,
}: {
  individualId: Individual.Id;
  kinds: readonly ActivityEvent.Kind[];
}): UseInfiniteQueryResult<CaseActivityFeedData, Error> {
  return useInfiniteQuery({
    queryKey: [...buildCaseActivityFeedQueryKey(individualId), kinds],
    queryFn: (context) => {
      return ActivityEventClient.getCaseActivityPage({
        individualId,
        kinds,
        before: context.pageParam,
        limit: PAGE_SIZE,
      });
    },
    initialPageParam: undefined as ActivityFeedCursor | undefined,
    getNextPageParam: _buildCursorFromPage,
    refetchOnWindowFocus: true,
    // The feed is posted to, edited, and reacted to on the same screen, so a
    // restored or cached copy may predate those changes. Always refetch on
    // mount, and never write the feed to the IndexedDB persister, whose
    // throttled writes could restore a pre-mutation snapshot as fresh.
    ...ALWAYS_REFETCH_ON_MOUNT,
    meta: { persist: false },
  });
}

/**
 * A case's feed, oldest entry first, loaded newest page first. When a
 * comment is linked, keeps loading earlier pages until it is present, a
 * page fails, or the page cap is reached.
 */
export function useCaseActivityFeed(options: {
  individualId: Individual.Id;
  kinds: readonly ActivityEvent.Kind[];
  linkedCommentId: string | undefined;
}): CaseActivityFeedState {
  const { individualId, kinds, linkedCommentId } = options;
  const query = useCaseActivityInfiniteQuery({ individualId, kinds });
  const { fetchNextPage, isFetchingNextPage, isFetchNextPageError } = query;
  const entries = useMemo(() => {
    return _getEntriesFromData(query.data);
  }, [query.data]);
  const isSeekingLinkedComment = useSeekLinkedComment({
    seekKey: `${individualId}:${linkedCommentId}`,
    canSeek:
      query.isSuccess &&
      !_hasLinkedComment({ entries, linkedCommentId }) &&
      query.hasNextPage &&
      !isFetchNextPageError,
    isFetchingNextPage,
    fetchNextPage,
  });

  return {
    entries,
    isLoading: query.isLoading,
    isLoadError: query.isLoadingError,
    hasEarlier: query.hasNextPage,
    isLoadingEarlier: isFetchingNextPage,
    hasEarlierError: isFetchNextPageError,
    isSeekingLinkedComment,
    pageCount: query.data?.pages.length ?? 0,
    loadEarlier: () => {
      void fetchNextPage();
    },
    retry: () => {
      void query.refetch();
    },
    isRetrying: query.isLoadingError && query.isFetching,
  };
}
