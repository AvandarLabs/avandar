import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { describeFilterSentence } from "@/views/DataPageView/page/filters/describeFilterSentence";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { SpokenFilterChange } from "./useSpokenFilterChange";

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
  const unfollowed =
    count > 0
      ? plural(count, {
          one: "# block did not change.",
          other: "# blocks did not change.",
        })
      : "";
  return [describeFilterSentence({ label, test, i18n }), unfollowed]
    .filter(Boolean)
    .join(" ");
}
