import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { FindLocationsCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsCallout";

type Props = Readonly<{ remainingLookups: number }>;

/** Says that the lookups left this month cover only part of the run. */
export function AllowanceNotice({ remainingLookups }: Props): JSX.Element {
  const { t } = useLingui();
  return remainingLookups === 0 ? (
    <FindLocationsCallout
      isWarning
      title={t`No lookups left this month`}
      message={t`Your workspace has used all its lookups for this month. Close this window and start again next month.`}
    />
  ) : (
    <FindLocationsCallout
      isWarning
      title={t`Not enough lookups left this month`}
      message={plural(remainingLookups, {
        one: "Your workspace has # lookup left, so this run finds the address shared by the most rows. You can find the rest next month.",
        other:
          "Your workspace has # lookups left, so this run finds the addresses shared by the most rows. You can find the rest next month.",
      })}
    />
  );
}
