import { useLingui } from "@lingui/react/macro";
import { useMemo, useRef } from "react";
import { CaseActivityDayGroup } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityDayGroup";
import classes from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityFeed.module.css";
import { EarlierActivityControl } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/EarlierActivityControl";
import { groupActivityByDay } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/groupActivityByDay";
import { useKeepScrollOnPrepend } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/useKeepScrollOnPrepend";
import type { ActivityFeedItemProps } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/activityFeedItemRenderers";
import type { CaseActivityFeedState } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/useCaseActivityFeed";
import type { ReactNode } from "react";

type Props = {
  caseKey: string;
  feed: CaseActivityFeedState;
  itemProps: Omit<ActivityFeedItemProps, "entry">;
};

/**
 * Day-grouped feed list with the earlier-activity control rendered by
 * `CaseActivityFeedContent`.
 */
export function CaseActivityFeedList({
  caseKey,
  feed,
  itemProps,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const feedRef = useRef<HTMLDivElement>(null);
  const rememberScrollPosition = useKeepScrollOnPrepend(feedRef, {
    pageCount: feed.pageCount,
    hasError: feed.hasEarlierError,
    resetKey: caseKey,
  });
  const dayGroups = useMemo(() => {
    return groupActivityByDay(feed.entries);
  }, [feed.entries]);

  return (
    <div
      ref={feedRef}
      className={classes.feed}
      role="feed"
      aria-label={t`Activity`}
      aria-busy={feed.isLoadingEarlier}
    >
      {feed.hasEarlier ? (
        <EarlierActivityControl
          hasError={feed.hasEarlierError}
          isLoading={feed.isLoadingEarlier}
          onLoadEarlier={() => {
            rememberScrollPosition();
            feed.loadEarlier();
          }}
        />
      ) : null}
      {dayGroups.map((group) => {
        return (
          <CaseActivityDayGroup
            key={group.dayKey}
            group={group}
            itemProps={itemProps}
          />
        );
      })}
    </div>
  );
}
