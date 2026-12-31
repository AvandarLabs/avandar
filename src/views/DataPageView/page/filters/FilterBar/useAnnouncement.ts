import { useAnnouncementText } from "./useAnnouncementText";
import { useSpokenFilterChange } from "./useSpokenFilterChange";
import type { FilterBarProps } from "./FilterBar.types";

/**
 * What a filter bar says aloud after a choice: once, however many blocks there
 * are. A choice changed from outside, for example by an undo, is said as it now
 * is.
 */
export function useAnnouncement({
  filters,
  choices,
  countUnfollowed,
}: Readonly<
  Pick<FilterBarProps, "filters" | "choices" | "countUnfollowed">
>): Pick<
  ReturnType<typeof useSpokenFilterChange>,
  "announceChoice" | "announceReset"
> & { announcement: string } {
  const { spoken, announceChoice, announceReset } = useSpokenFilterChange({
    choices,
    countUnfollowed,
  });
  const announcement = useAnnouncementText({ spoken, filters });
  return { announcement, announceChoice, announceReset };
}
