import { useLingui } from "@lingui/react/macro";
import { Loader } from "@mantine/core";
import { match } from "ts-pattern";
import { RunSummaryContents } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/RunSummaryContents";
import { FindLocationsCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsCallout";
import type { RunSummaryState } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/useRunSummary";

type Props = Readonly<{ state: RunSummaryState }>;

/** What the run covers, or why that is not shown yet. */
export function RunSummaryDetails({ state }: Props): JSX.Element {
  const { t } = useLingui();
  return match(state)
    .with({ status: "choiceMissing" }, () => {
      return (
        <FindLocationsCallout
          title={t`Part of the address is missing`}
          message={t`An address column is no longer in this dataset, or no country is chosen. Go back and choose again.`}
        />
      );
    })
    .with({ status: "failed" }, () => {
      return (
        <FindLocationsCallout
          title={t`The addresses could not be counted`}
          message={t`Check your internet connection. Then go back and select Next to try again.`}
        />
      );
    })
    .with({ status: "counting" }, () => {
      return <Loader size="sm" aria-label={t`Counting addresses`} />;
    })
    .with({ status: "ready" }, ({ summary }) => {
      return <RunSummaryContents summary={summary} />;
    })
    .exhaustive();
}
