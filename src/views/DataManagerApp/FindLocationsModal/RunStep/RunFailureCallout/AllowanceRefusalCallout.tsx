import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { FindLocationsCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsCallout";

type Props = Readonly<{
  /** Counted by the refused start, or undefined when it gave no count. */
  remainingLookups: number | undefined;

  /** The text of the button that starts the run. */
  startLabel: string;
}>;

/**
 * Says that the run needs more lookups than are left. The count leaves out
 * lookups set aside for other runs, so it can be far below the one shown
 * before the press.
 */
export function AllowanceRefusalCallout(props: Props): JSX.Element {
  const { remainingLookups, startLabel } = props;
  const { t } = useLingui();
  const title = t`Not enough lookups left`;
  if (remainingLookups === undefined) {
    return (
      <FindLocationsCallout
        title={title}
        message={t`Your workspace does not have enough lookups left this month for this run. Close this window, then try again when any other runs finish or next month.`}
      />
    );
  }
  return (
    <FindLocationsCallout
      title={title}
      message={
        remainingLookups === 0
          ? t`Your workspace has no lookups left this month, not counting those set aside for other runs. Close this window, then try again when those runs finish or next month.`
          : plural(remainingLookups, {
              one: `Your workspace has # lookup left this month, not counting those set aside for other runs. Select ${startLabel} to find the address shared by the most rows.`,
              other: `Your workspace has # lookups left this month, not counting those set aside for other runs. Select ${startLabel} to find the addresses shared by the most rows.`,
            })
      }
    />
  );
}
