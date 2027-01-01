import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { useKeepModalOpenWhile } from "@/lib/hooks/ui/useKeepModalOpenWhile";
import { FindLocationsActivePage } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsActivePage";
import { useFindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import { FindLocationsStepper } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsStepper";
import { useFindLocationsSteps } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/useFindLocationsSteps/useFindLocationsSteps";
import { makeInitialDraftFromChoicesAndSettings } from "@/views/DataManagerApp/FindLocationsModal/makeInitialDraftFromChoicesAndSettings/makeInitialDraftFromChoicesAndSettings";
import { usePreviewLookups } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/usePreviewLookups";
import { useStartLocationsRun } from "@/views/DataManagerApp/FindLocationsModal/RunStep/useStartLocationsRun";
import type { FindLocationsInitialStep } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

type Props = Readonly<{
  initialStep: FindLocationsInitialStep;
  modalId: string | undefined;
}>;

/**
 * Starts the steps at the address choice, or at the agreement when
 * `initialStep` asks for it and the saved settings can be agreed to as they
 * are. Settings that name a column the dataset lost would read a different
 * address.
 */
function useStepsFromSavedSettings(initialStep: FindLocationsInitialStep) {
  const { i18n } = useLingui();
  const { choices, saved } = useFindLocationsContext();
  const [initialDraft] = useState(() => {
    return makeInitialDraftFromChoicesAndSettings({
      choices,
      saved,
      uiLocale: i18n.locale,
    });
  });
  const canOpenAtAgreement =
    initialStep === "confirm" &&
    saved !== undefined &&
    initialDraft.addressColumnIds.length === saved.addressColumnIds.length;
  return useFindLocationsSteps({
    initialDraft,
    initialStep: canOpenAtAgreement ? "checkAndAgree" : "chooseAddress",
  });
}

/**
 * The stepper and its current page. It stays mounted while the pages change,
 * so it holds what outlives a page: the draft, the agreement, the previewed
 * matches, and a run being started. It keeps the modal open for that start.
 */
export function FindLocationsSteps({
  initialStep,
  modalId,
}: Props): JSX.Element {
  const steps = useStepsFromSavedSettings(initialStep);
  const agreed = "summary" in steps.page ? steps.page.summary : undefined;
  const starter = useStartLocationsRun(agreed);
  const lookups = usePreviewLookups(agreed, starter.failure?.kind);
  useKeepModalOpenWhile(starter.isStarting, modalId);
  return (
    <FindLocationsStepper activeStep={steps.page.step}>
      <FindLocationsActivePage
        steps={steps}
        lookups={lookups}
        starter={starter}
      />
    </FindLocationsStepper>
  );
}
