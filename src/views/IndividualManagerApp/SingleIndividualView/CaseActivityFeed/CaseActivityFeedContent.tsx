import { Center, Loader } from "@mantine/core";
import { CaseActivityFeedEmptyState } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityFeedEmptyState";
import { CaseActivityFeedList } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityFeedList";
import { CaseActivityFeedLoadError } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityFeedLoadError";
import type { ActivityFeedItemProps } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/activityFeedItemRenderers";
import type { CaseActivityFeedState } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/useCaseActivityFeed";
import type { ReactNode } from "react";

type Props = {
  /** Identifies the case, so state kept for one case never leaks to another. */
  caseKey: string;
  feed: CaseActivityFeedState;
  itemProps: Omit<ActivityFeedItemProps, "entry">;
};

/**
 * The body of a case's feed: a loader, the load failure, the empty state,
 * or the entries by day with the control that loads older ones. Loading
 * older entries keeps the reader's place.
 */
export function CaseActivityFeedContent({
  caseKey,
  feed,
  itemProps,
}: Props): ReactNode {
  if (feed.isLoading) {
    return (
      <Center py="xl">
        <Loader size="sm" />
      </Center>
    );
  }
  if (feed.isLoadError) {
    return (
      <CaseActivityFeedLoadError
        isRetrying={feed.isRetrying}
        onRetry={feed.retry}
      />
    );
  }
  if (feed.entries.length === 0) {
    return <CaseActivityFeedEmptyState />;
  }
  return (
    <CaseActivityFeedList caseKey={caseKey} feed={feed} itemProps={itemProps} />
  );
}
