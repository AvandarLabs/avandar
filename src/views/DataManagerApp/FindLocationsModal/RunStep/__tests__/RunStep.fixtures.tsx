/** The run page in a window the person agreed in, for the `RunStep` tests. */
import { expect, vi } from "vitest";
import { BackgroundJobClientError } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClientError";
import { GeocodeStartRefusedError } from "@/clients/jobs/BackgroundJobClient/GeocodeStartRefusedError";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import {
  TEST_DRAFT,
  TEST_JOB_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  createTestContextValue,
  renderInFindLocationsContext,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.fixtures";
import {
  createFakeServices,
  makeAgreedRunSummary,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import { useFindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import { useFindLocationsSteps } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/useFindLocationsSteps/useFindLocationsSteps";
import { usePreviewLookups } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/usePreviewLookups";
import { RunStep } from "@/views/DataManagerApp/FindLocationsModal/RunStep/RunStep";
import { useStartLocationsRun } from "@/views/DataManagerApp/FindLocationsModal/RunStep/useStartLocationsRun";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { GeocodeStartRefusal } from "@/clients/jobs/BackgroundJobClient/GeocodeStartRefusedError";
import type {
  AgreedRunSummary,
  FindLocationsServices,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { FindLocationsContextValue } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import type { Mock } from "vitest";

/** The window as it stands from the agreement on, moved by plain buttons. */
function RunWindow({
  agreed: agreedOverrides,
}: {
  agreed: Partial<AgreedRunSummary>;
}): JSX.Element {
  const { services } = useFindLocationsContext();
  const steps = useFindLocationsSteps({
    initialDraft: TEST_DRAFT,
    initialStep: "checkAndAgree",
  });
  const { page } = steps;
  const agreed = "summary" in page ? page.summary : undefined;
  const starter = useStartLocationsRun(agreed);
  const lookups = usePreviewLookups(agreed, starter.failure?.kind);
  if (page.step === "run") {
    return (
      <RunStep
        summary={page.summary}
        starter={starter}
        hasAgreementEnded={lookups.status === "settingsChanged"}
        onBack={steps.goBackToPreview}
      />
    );
  }
  return page.step === "preview" ? (
    <>
      <button onClick={steps.goBackToChooseAddress}>Choose again</button>
      <button onClick={steps.goToRun}>Next</button>
    </>
  ) : (
    <button
      onClick={() => {
        steps.goToCheckAndAgree();
        const agreementId = steps.beginAgreement();
        steps.completeAgreement(
          makeAgreedRunSummary({ ...agreedOverrides, agreementId, services }),
        );
      }}
    >
      Agree
    </button>
  );
}

/** Clicks the button called `name`. */
export function press(name: string): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

/** Agrees and goes on to the run page. */
export function agreeAndGoToRun(): void {
  press("Agree");
  press("Next");
}

/** A window open at the run page, and what it calls. */
type OpenedRun = {
  services: FindLocationsServices;
  onRunStarted: Mock;
  onClose: Mock;
  changeContext: (overrides: Partial<FindLocationsContextValue>) => void;
};

/** A fake of the start call. */
type StartRunMock = Mock<FindLocationsServices["startRun"]>;

/** Opens the window at the run page. */
export function openRun(
  options: {
    services?: Partial<FindLocationsServices>;
    agreed?: Partial<AgreedRunSummary>;
  } = {},
): OpenedRun {
  const services = createFakeServices(options.services);
  const onRunStarted = vi.fn();
  const onClose = vi.fn();
  const contextValue = createTestContextValue({
    services,
    onRunStarted,
    onClose,
  });
  const { changeContext } = renderInFindLocationsContext(
    <RunWindow agreed={options.agreed ?? {}} />,
    contextValue,
  );
  agreeAndGoToRun();
  return {
    services,
    onRunStarted,
    onClose,
    changeContext: (overrides: Partial<FindLocationsContextValue>) => {
      changeContext({ ...contextValue, ...overrides });
    },
  };
}

/** A start the server refuses once, and accepts after that. */
export function refuseWith(refusal: GeocodeStartRefusal): StartRunMock {
  return vi
    .fn<FindLocationsServices["startRun"]>()
    .mockRejectedValueOnce(new GeocodeStartRefusedError(refusal))
    .mockResolvedValue(TEST_JOB_ID);
}

/** A start whose reply is lost once, so it may have been accepted. */
export function loseReplyOnce(): StartRunMock {
  return vi
    .fn<FindLocationsServices["startRun"]>()
    .mockRejectedValueOnce(new BackgroundJobClientError("transient"))
    .mockResolvedValue(TEST_JOB_ID);
}

/** A start the test answers when it wants to. */
export function makeHeldStart(): {
  startRun: StartRunMock;
  accept: () => Promise<void>;
} {
  const reply = Promise.withResolvers<BackgroundJob.Id>();
  const startRun = vi.fn<FindLocationsServices["startRun"]>(() => {
    return reply.promise;
  });
  return {
    startRun,
    accept: async () => {
      await act(async () => {
        reply.resolve(TEST_JOB_ID);
      });
    },
  };
}

/** Waits until the one start was sent. */
export async function waitForSentStart(
  services: FindLocationsServices,
): Promise<void> {
  await waitFor(() => {
    expect(services.startRun).toHaveBeenCalledTimes(1);
  });
}
