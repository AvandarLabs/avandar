import { match } from "ts-pattern";
import { CheckAndAgreeStep } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/CheckAndAgreeStep";
import { ChooseAddressStep } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/ChooseAddressStep";
import { useFindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import { SetupFailureCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/SetupFailureCallout";
import { PreviewStep } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewStep";
import { RunStep } from "@/views/DataManagerApp/FindLocationsModal/RunStep/RunStep";
import type { FindLocationsSteps } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/useFindLocationsSteps/useFindLocationsSteps";
import type { PreviewLookupsState } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/usePreviewLookups";
import type { LocationsRunStarter } from "@/views/DataManagerApp/FindLocationsModal/RunStep/useStartLocationsRun";

type Props = Readonly<{
  steps: FindLocationsSteps;
  lookups: PreviewLookupsState;
  starter: LocationsRunStarter;
}>;

/** The "Choose address" page, or why the setup it needs could not be read. */
function _renderChooseAddress(
  options: Readonly<{
    steps: FindLocationsSteps;
    setupStatus: string;
    readSetupAgain: () => void;
  }>,
): JSX.Element {
  const { readSetupAgain, setupStatus, steps } = options;
  return setupStatus === "failed" ? (
    <SetupFailureCallout onRetry={readSetupAgain} />
  ) : (
    <ChooseAddressStep
      draft={steps.draft}
      onDraftChange={steps.changeDraft}
      onNext={steps.goToCheckAndAgree}
    />
  );
}

/** The page of the current step, wired to the moves between steps. */
export function FindLocationsActivePage(props: Props): JSX.Element {
  const { lookups, starter, steps } = props;
  const { readSetupAgain, setupStatus } = useFindLocationsContext();
  return match(steps.page)
    .with({ step: "chooseAddress" }, () => {
      return _renderChooseAddress({ steps, setupStatus, readSetupAgain });
    })
    .with({ step: "checkAndAgree" }, () => {
      return (
        <CheckAndAgreeStep
          draft={steps.draft}
          onBack={steps.goBackToChooseAddress}
          beginAgreement={steps.beginAgreement}
          onAgreed={steps.completeAgreement}
        />
      );
    })
    .with({ step: "preview" }, () => {
      return (
        <PreviewStep
          lookups={lookups}
          onBack={steps.goBackToChooseAddress}
          onNext={steps.goToRun}
        />
      );
    })
    .with({ step: "run" }, ({ summary }) => {
      return (
        <RunStep
          summary={summary}
          starter={starter}
          hasAgreementEnded={lookups.status === "settingsChanged"}
          onBack={steps.goBackToPreview}
        />
      );
    })
    .exhaustive();
}
