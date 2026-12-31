import { plural } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { match } from "ts-pattern";
import type { SkippedFilterLineData } from "./SkippedFilterPresentation";
import type { ReactNode } from "react";

/** Why the author's block did not follow, where there is something to say. */
export function SkipReason({
  line,
  names,
  isMap,
}: Readonly<{
  line: SkippedFilterLineData;
  names: string;
  isMap: boolean;
}>): ReactNode {
  const count = line.skipped.length;
  const dataName = line.unlinked?.name;
  return match(line.skipped[0]!.reason)
    .with("no_field", () => {
      return <Trans>This data has no {names}.</Trans>;
    })
    .with("not_linked", () => {
      return dataName === undefined ? null : (
        <Trans>
          The {names} in {dataName} isn't linked yet.
        </Trans>
      );
    })
    .with("turned_off", () => {
      return plural(count, {
        one: "It is turned off for this block.",
        other: "They are turned off for this block.",
      });
    })
    .with("totals_only", () => {
      return <Trans>This block only has totals.</Trans>;
    })
    .with("not_supported", () => {
      return isMap ? <Trans>Maps don't follow filters yet.</Trans> : null;
    })
    .with("own_filter", () => {
      return <Trans>This block has its own.</Trans>;
    })
    .exhaustive();
}
