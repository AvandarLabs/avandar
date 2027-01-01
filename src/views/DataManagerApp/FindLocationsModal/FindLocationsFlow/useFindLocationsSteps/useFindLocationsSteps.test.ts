// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { act, renderHook } from "@/test-utils";
import {
  CITY_COLUMN,
  DISTRICT_COLUMN,
  makeAgreedRunSummary,
  STREET_COLUMN,
  TEST_DRAFT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.fixtures";
import { useFindLocationsSteps } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/useFindLocationsSteps/useFindLocationsSteps";
import type { AddressSettingsDraft } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/** Opens the flow with the test draft. `run` makes one move at a time. */
function _openSteps(
  initialStep: "chooseAddress" | "checkAndAgree" = "chooseAddress",
) {
  const { result } = renderHook(() => {
    return useFindLocationsSteps({ initialDraft: TEST_DRAFT, initialStep });
  });
  return {
    result,
    run: (move: (steps: typeof result.current) => void) => {
      act(() => {
        move(result.current);
      });
    },
  };
}

describe("useFindLocationsSteps", () => {
  it("opens at the page it is given", () => {
    const { result } = _openSteps("checkAndAgree");

    expect(result.current.page).toEqual({ step: "checkAndAgree" });
  });

  it("walks forward and back with the same agreed summary", () => {
    const summary = makeAgreedRunSummary();
    const { result, run } = _openSteps();

    run((steps) => {
      steps.goToCheckAndAgree();
    });
    run((steps) => {
      steps.completeAgreement(summary);
    });
    expect(result.current.page).toEqual({ step: "preview", summary });

    run((steps) => {
      steps.goToRun();
    });
    expect(result.current.page).toEqual({ step: "run", summary });

    run((steps) => {
      steps.goBackToPreview();
    });
    expect(result.current.page).toEqual({ step: "preview", summary });
  });

  it("keeps the draft across pages", () => {
    const { result, run } = _openSteps();

    run((steps) => {
      steps.changeDraft({ ...TEST_DRAFT, language: "es" });
    });
    run((steps) => {
      steps.goToCheckAndAgree();
    });

    expect(result.current.draft.language).toBe("es");
  });

  it("needs a new agreement after going back to the address choice", () => {
    const { result, run } = _openSteps("checkAndAgree");
    run((steps) => {
      steps.completeAgreement(makeAgreedRunSummary());
    });

    run((steps) => {
      steps.goBackToChooseAddress();
    });
    run((steps) => {
      steps.goToRun();
    });
    expect(result.current.page).toEqual({ step: "chooseAddress" });

    run((steps) => {
      steps.goToCheckAndAgree();
    });
    expect(result.current.page).toEqual({ step: "checkAndAgree" });
  });

  it.each(["preview", "run"] as const)(
    "ends the agreement when the draft changes on the %s page",
    (step) => {
      const { result, run } = _openSteps("checkAndAgree");
      run((steps) => {
        steps.completeAgreement(makeAgreedRunSummary());
      });
      if (step === "run") {
        run((steps) => {
          steps.goToRun();
        });
      }

      run((steps) => {
        steps.changeDraft({ ...TEST_DRAFT, countryCode: "cl" });
      });

      expect(result.current.page).toEqual({ step: "chooseAddress" });
      expect(result.current.draft.countryCode).toBe("cl");
    },
  );

  it("stays on the address choice when a save finishes after going back", () => {
    const { result, run } = _openSteps("checkAndAgree");

    run((steps) => {
      steps.goBackToChooseAddress();
    });
    run((steps) => {
      steps.completeAgreement(makeAgreedRunSummary());
    });

    expect(result.current.page).toEqual({ step: "chooseAddress" });
  });

  it.each<{ label: string; change: Partial<AddressSettingsDraft> }>([
    { label: "country", change: { countryCode: "cl" } },
    { label: "language", change: { language: "es" } },
    {
      label: "column order",
      change: {
        addressColumnIds: [
          DISTRICT_COLUMN.id,
          STREET_COLUMN.id,
          CITY_COLUMN.id,
        ],
      },
    },
    {
      label: "columns",
      change: { addressColumnIds: [STREET_COLUMN.id, CITY_COLUMN.id] },
    },
  ])(
    "ignores an agreement saved for a different $label than the draft's",
    ({ change }) => {
      const { result, run } = _openSteps();
      run((steps) => {
        steps.changeDraft({ ...TEST_DRAFT, ...change });
      });
      run((steps) => {
        steps.goToCheckAndAgree();
      });

      run((steps) => {
        steps.completeAgreement(makeAgreedRunSummary());
      });

      expect(result.current.page).toEqual({ step: "checkAndAgree" });
    },
  );
});
