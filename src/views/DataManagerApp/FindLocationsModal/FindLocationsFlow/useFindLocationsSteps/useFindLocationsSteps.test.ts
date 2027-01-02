// @vitest-environment happy-dom
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { act, renderHook } from "@/test-utils";
import {
  CITY_COLUMN,
  DISTRICT_COLUMN,
  STREET_COLUMN,
  TEST_DRAFT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { createTestContextValue } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.fixtures";
import {
  createFakeServices,
  makeAgreedRunSummary,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import { FindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import { useFindLocationsSteps } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/useFindLocationsSteps/useFindLocationsSteps";
import type {
  AddressSettingsDraft,
  AgreedRunSummary,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { FindLocationsSteps } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/useFindLocationsSteps/useFindLocationsSteps";
import type { ReactNode } from "react";

/**
 * Opens the flow with the test draft. `run` makes one move at a time, and
 * `startNewSession` shows the same window with new services.
 */
function _openSteps(
  initialStep: "chooseAddress" | "checkAndAgree" = "chooseAddress",
) {
  let services = createFakeServices();
  const { rerender, result } = renderHook(
    () => {
      return useFindLocationsSteps({ initialDraft: TEST_DRAFT, initialStep });
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => {
        const value = createTestContextValue({ services });
        return createElement(
          FindLocationsContext.Provider,
          { value },
          children,
        );
      },
    },
  );
  return {
    result,
    startNewSession: () => {
      services = createFakeServices();
      rerender();
    },
    run: <Result>(move: (steps: FindLocationsSteps) => Result): Result => {
      // For a plain callback `act` returns a thenable, not the result.
      const results: Result[] = [];
      act(() => {
        results.push(move(result.current));
      });
      return results[0]!;
    },
  };
}

/** Agrees and leaves the save under way. Returns what was agreed to. */
function _beginAgreement(steps: FindLocationsSteps): AgreedRunSummary {
  return makeAgreedRunSummary({ agreementId: steps.beginAgreement() });
}

/** Agrees and completes the save at once. Returns what was agreed to. */
function _agree(steps: FindLocationsSteps): AgreedRunSummary {
  const summary = _beginAgreement(steps);
  steps.completeAgreement(summary);
  return summary;
}

describe("useFindLocationsSteps", () => {
  it("opens at the page it is given", () => {
    const { result } = _openSteps("checkAndAgree");

    expect(result.current.page).toEqual({ step: "checkAndAgree" });
  });

  it("walks forward and back with the same agreed summary", () => {
    const { result, run } = _openSteps();

    run((steps) => {
      steps.goToCheckAndAgree();
    });
    const summary = run(_agree);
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
    run(_agree);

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
      run(_agree);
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

  describe("when a save finishes late", () => {
    it("stays on the address choice after going back", () => {
      const { result, run } = _openSteps("checkAndAgree");
      const summary = run(_beginAgreement);

      run((steps) => {
        steps.goBackToChooseAddress();
      });
      run((steps) => {
        steps.completeAgreement(summary);
      });

      expect(result.current.page).toEqual({ step: "chooseAddress" });
    });

    it("stays on the agreement after going back and forward again", () => {
      const { result, run } = _openSteps("checkAndAgree");
      const summary = run(_beginAgreement);

      run((steps) => {
        steps.goBackToChooseAddress();
      });
      run((steps) => {
        steps.goToCheckAndAgree();
      });
      run((steps) => {
        steps.completeAgreement(summary);
      });

      expect(result.current.page).toEqual({ step: "checkAndAgree" });
    });

    it("stays on the agreement after the draft changed and changed back", () => {
      const { result, run } = _openSteps("checkAndAgree");
      const summary = run(_beginAgreement);

      run((steps) => {
        steps.changeDraft({ ...TEST_DRAFT, countryCode: "cl" });
      });
      run((steps) => {
        steps.changeDraft(TEST_DRAFT);
      });
      run((steps) => {
        steps.completeAgreement(summary);
      });

      expect(result.current.page).toEqual({ step: "checkAndAgree" });
    });

    it("previews only the newest of two agreements, whichever finishes first", () => {
      const { result, run } = _openSteps("checkAndAgree");
      const older = run(_beginAgreement);
      const newest = run(_beginAgreement);

      run((steps) => {
        steps.completeAgreement(older);
      });
      expect(result.current.page).toEqual({ step: "checkAndAgree" });

      run((steps) => {
        steps.completeAgreement(newest);
      });
      expect(result.current.page).toEqual({ step: "preview", summary: newest });

      run((steps) => {
        steps.completeAgreement(older);
      });
      expect(result.current.page).toEqual({ step: "preview", summary: newest });
    });
  });

  describe("when the session changes", () => {
    it.each(["preview", "run"] as const)(
      "drops what was agreed to on the %s page and cannot go on to the run",
      (step) => {
        const { result, run, startNewSession } = _openSteps("checkAndAgree");
        run(_agree);
        if (step === "run") {
          run((steps) => {
            steps.goToRun();
          });
        }

        startNewSession();
        run((steps) => {
          steps.goToRun();
        });

        expect(result.current.page).toEqual({
          step: "preview",
          summary: undefined,
        });
      },
    );

    it("stays on the agreement when the earlier session's save finishes", () => {
      const { result, run, startNewSession } = _openSteps("checkAndAgree");
      const summary = run(_beginAgreement);

      startNewSession();
      run((steps) => {
        steps.completeAgreement(summary);
      });

      expect(result.current.page).toEqual({ step: "checkAndAgree" });
    });

    it("keeps the draft and takes a new agreement", () => {
      const { result, run, startNewSession } = _openSteps("checkAndAgree");
      run(_agree);
      startNewSession();

      run((steps) => {
        steps.goBackToChooseAddress();
      });
      run((steps) => {
        steps.goToCheckAndAgree();
      });
      const summary = run(_agree);

      expect(result.current.draft).toEqual(TEST_DRAFT);
      expect(result.current.page).toEqual({ step: "preview", summary });
    });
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

      run(_agree);

      expect(result.current.page).toEqual({ step: "checkAndAgree" });
    },
  );
});
