import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { describeFilterTest } from "@/views/DataPageView/page/filters/describeFilterTest";
import { formatFilterDays } from "@/views/DataPageView/page/filters/formatFilterDays";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { SpokenFilterChange } from "./useSpokenFilterChange";

function _unchangedBlocksText(count: number): string {
  return count > 0
    ? plural(count, {
        one: "# block did not change.",
        other: "# blocks did not change.",
      })
    : "";
}

/**
 * Words the last thing done to some filters. Empty when there is nothing to
 * say, for example once its filter is gone.
 */
export function useAnnouncementText({
  spoken,
  filters,
}: Readonly<{
  spoken: SpokenFilterChange | undefined;
  filters: readonly DataPageDocument.Filter[];
}>): string {
  const { t, i18n } = useLingui();
  if (spoken?.kind === "reset") {
    return spoken.label === "clear" ? t`Filters cleared.` : t`Filters reset.`;
  }
  const isThere = filters.some(({ id }) => {
    return id === spoken?.filterId;
  });
  if (!spoken || !isThere) {
    return "";
  }
  const { label, test, count } = spoken;
  const unfollowed = _unchangedBlocksText(count);
  const sentence = (() => {
    if (!test || "in" in test) {
      const value = describeFilterTest({ test, i18n });
      return t`${label} is ${value}.`;
    }
    if ("contains" in test) {
      const text = test.contains;
      return t`${label} contains "${text}".`;
    }
    const { from, to: end } = formatFilterDays({
      ...test,
      locale: i18n.locale,
    });
    if (from && end) {
      const to = end;
      return t`${label} is ${from} to ${to}.`;
    }
    const to = end!;
    return from ? t`${label} is from ${from}.` : t`${label} is until ${to}.`;
  })();
  return [sentence, unfollowed].filter(Boolean).join(" ");
}
