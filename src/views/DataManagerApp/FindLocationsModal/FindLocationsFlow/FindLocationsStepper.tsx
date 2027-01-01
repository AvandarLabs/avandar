import { useLingui } from "@lingui/react/macro";
import { Stepper } from "@mantine/core";
import type { FindLocationsStep } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { ReactNode } from "react";

const STEP_ORDER: readonly FindLocationsStep[] = [
  "chooseAddress",
  "checkAndAgree",
  "preview",
  "run",
];

type Props = Readonly<{
  activeStep: FindLocationsStep;

  /** The page of the active step. */
  children: ReactNode;
}>;

/**
 * The four steps of Find locations, with the active step's page below. The
 * steps are progress markers, not navigation: the pages move only through
 * their own buttons.
 */
export function FindLocationsStepper(props: Props): JSX.Element {
  const { activeStep, children } = props;
  const { t } = useLingui();
  const labels: Record<FindLocationsStep, string> = {
    chooseAddress: t`Address`,
    checkAndAgree: t`Check and agree`,
    preview: t`Preview`,
    run: t`Start`,
  };
  const activeIndex = STEP_ORDER.indexOf(activeStep);
  return (
    <Stepper active={activeIndex} size="sm">
      {STEP_ORDER.map((step, index) => {
        return (
          <Stepper.Step
            key={step}
            label={labels[step]}
            aria-current={index === activeIndex ? "step" : undefined}
          >
            {index === activeIndex ? children : null}
          </Stepper.Step>
        );
      })}
    </Stepper>
  );
}
