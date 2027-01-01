/** The preview page in a window, for the `PreviewStep` tests. */
import { vi } from "vitest";
import { fireEvent, screen } from "@/test-utils";
import {
  makeChain,
  TEST_DRAFT,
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
import { PreviewStep } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewStep";
import { usePreviewLookups } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/usePreviewLookups";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type {
  AgreedRunSummary,
  FindLocationsServices,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { FindLocationsContextValue } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import type { Mock } from "vitest";

/** The window as it stands from the agreement on, moved by plain buttons. */
function PreviewWindow({
  agreed,
}: {
  agreed: Partial<AgreedRunSummary>;
}): JSX.Element {
  const { services } = useFindLocationsContext();
  const steps = useFindLocationsSteps({
    initialDraft: TEST_DRAFT,
    initialStep: "checkAndAgree",
  });
  const { page } = steps;
  const lookups = usePreviewLookups(
    "summary" in page ? page.summary : undefined,
  );
  if (page.step === "preview") {
    return (
      <PreviewStep
        lookups={lookups}
        onBack={steps.goBackToChooseAddress}
        onNext={steps.goToRun}
      />
    );
  }
  return page.step === "run" ? (
    <button onClick={steps.goBackToPreview}>Back from the run</button>
  ) : (
    <button
      onClick={() => {
        steps.goToCheckAndAgree();
        const agreementId = steps.beginAgreement();
        steps.completeAgreement(
          makeAgreedRunSummary({ ...agreed, agreementId, services }),
        );
      }}
    >
      Agree
    </button>
  );
}

/** The preview's calls, and a way to change what the window holds. */
type OpenedPreview = {
  services: FindLocationsServices;
  changeContext: (overrides: Partial<FindLocationsContextValue>) => void;
};

/** Searches the test answers by number, and the signals they were given. */
type HeldSearches = {
  searches: Array<
    PromiseWithResolvers<
      Awaited<ReturnType<FindLocationsServices["searchAddress"]>>
    >
  >;
  searchAddress: Mock<FindLocationsServices["searchAddress"]>;
  getSignals: () => Array<AbortSignal | undefined>;
};

/** Opens the window before anything was agreed to. */
export function openWindow(
  options: {
    services?: Partial<FindLocationsServices>;
    agreed?: Partial<AgreedRunSummary>;
  } = {},
): OpenedPreview {
  const services = createFakeServices(options.services);
  const contextValue = createTestContextValue({ services });
  const { changeContext } = renderInFindLocationsContext(
    <PreviewWindow agreed={options.agreed ?? {}} />,
    contextValue,
  );
  return {
    services,
    changeContext: (overrides: Partial<FindLocationsContextValue>) => {
      changeContext({ ...contextValue, ...overrides });
    },
  };
}

/** Clicks the button called `name`. */
export function press(name: string): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

/** Opens the preview by agreeing. */
export function openPreview(
  options: Parameters<typeof openWindow>[0] = {},
): OpenedPreview {
  const opened = openWindow(options);
  press("Agree");
  return opened;
}

/** Searches that stay open until the test answers them by number. */
export function makeHeldSearches(): HeldSearches {
  const searches: Array<
    PromiseWithResolvers<
      Awaited<ReturnType<FindLocationsServices["searchAddress"]>>
    >
  > = [];
  const searchAddress = vi.fn<FindLocationsServices["searchAddress"]>(() => {
    const search =
      Promise.withResolvers<
        Awaited<ReturnType<FindLocationsServices["searchAddress"]>>
      >();
    searches.push(search);
    return search.promise;
  });
  return {
    searches,
    searchAddress,
    getSignals: () => {
      return searchAddress.mock.calls.map(([{ signal }]) => {
        return signal;
      });
    },
  };
}

/** `count` different one-level addresses. */
export function makeNumberedChains(count: number): GeocodeChain[] {
  return Array.from({ length: count }, (_item, index) => {
    return makeChain({ addressText: `Calle Falsa ${index + 1}` });
  });
}
