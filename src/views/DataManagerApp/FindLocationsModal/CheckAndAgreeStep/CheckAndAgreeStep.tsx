import { useLingui } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { AddressChangeWarning } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/AddressChangeWarning";
import { AgreementFailureCallout } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/AgreementFailureCallout";
import { RunSummaryDetails } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/RunSummaryDetails";
import { SendingExplanation } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/SendingExplanation";
import { useAgreeAndPreview } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/useAgreeAndPreview";
import { useRunSummary } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/useRunSummary";
import { FindLocationsFooter } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsFooter";
import { FindLocationsStepHeading } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsStepHeading";
import type { RunSummaryState } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/useRunSummary";
import type {
  AddressSettingsDraft,
  AgreedRunSummary,
  RunSummary,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

type Props = Readonly<{
  draft: AddressSettingsDraft;
  onBack: () => void;

  /** Called on the press, before anything is saved. Returns its ID. */
  beginAgreement: () => string;

  /** Called once the agreed settings are saved and the dataset reloaded. */
  onAgreed: (summary: AgreedRunSummary) => void;
}>;

/** The summary a person can agree to, or undefined when there is none. */
function _getSummaryToAgreeTo(state: RunSummaryState): RunSummary | undefined {
  return state.status === "ready" &&
    state.summary.addressesToFindCount > 0 &&
    state.summary.chainsRefusal === undefined
    ? state.summary
    : undefined;
}

/**
 * Page 2 of Find locations: says the addresses go to Geoapify, shows what a
 * run covers and five sample texts, and asks for agreement. Nothing leaves
 * the browser until "Agree and preview", which saves the settings.
 */
export function CheckAndAgreeStep(props: Props): JSX.Element {
  const { beginAgreement, draft, onAgreed, onBack } = props;
  const { t } = useLingui();
  const agreement = useAgreeAndPreview({ draft, beginAgreement, onAgreed });
  const { agreedSummary, failure } = agreement;
  const state = useRunSummary({ draft, agreedSummary });
  const summaryToAgreeTo = _getSummaryToAgreeTo(state);
  const isSaved = failure?.kind === "notReloaded";
  return (
    <Stack gap="md">
      <FindLocationsStepHeading>
        {t`Check what will be sent`}
      </FindLocationsStepHeading>
      <SendingExplanation />
      <RunSummaryDetails state={state} />
      {summaryToAgreeTo?.isChangingAddress && !isSaved ? (
        <AddressChangeWarning />
      ) : null}
      {failure === undefined || state.status === "choiceMissing" ? null : (
        <AgreementFailureCallout
          failure={failure}
          onRetryReload={agreement.retryReload}
        />
      )}
      <FindLocationsFooter onBack={onBack}>
        <Button
          disabled={summaryToAgreeTo === undefined || isSaved}
          loading={agreement.isWorking}
          onClick={() => {
            if (summaryToAgreeTo !== undefined) {
              agreement.agree(summaryToAgreeTo);
            }
          }}
        >
          {t`Agree and preview`}
        </Button>
      </FindLocationsFooter>
    </Stack>
  );
}
