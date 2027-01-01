import { useState } from "react";
import { uuid } from "$/lib/uuid";
import { isChangingAddressSettings } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/isChangingAddressSettings/isChangingAddressSettings";
import type {
  AddressSettingsDraft,
  AgreedRunSummary,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { Dispatch, SetStateAction } from "react";

/**
 * The page on screen. The last two exist only under an agreement and carry
 * the summary the person agreed to.
 */
export type FindLocationsPage =
  | { step: "chooseAddress" }
  | { step: "checkAndAgree" }
  | { step: "preview"; summary: AgreedRunSummary }
  | { step: "run"; summary: AgreedRunSummary };

/** The flow's current page and draft, and the moves between pages. */
export type FindLocationsSteps = {
  page: FindLocationsPage;
  draft: AddressSettingsDraft;

  /** Changes the draft, and ends an agreement made for the old one. */
  changeDraft: (draft: AddressSettingsDraft) => void;
  goToCheckAndAgree: () => void;

  /**
   * Call it when the person agrees, before the settings are saved. Returns
   * the ID to put in the `agreementId` of the summary they agreed to.
   */
  beginAgreement: () => string;

  /**
   * Shows the preview of what was agreed to, once the settings are saved.
   * Does nothing unless that is still the newest agreement: leaving the
   * agreement page, changing the draft or agreeing again ends it.
   */
  completeAgreement: (summary: AgreedRunSummary) => void;
  goToRun: () => void;

  /** Ends the agreement: the preview and the run need a new one. */
  goBackToChooseAddress: () => void;
  goBackToPreview: () => void;
};

type StepsState = {
  page: FindLocationsPage;
  draft: AddressSettingsDraft;

  /** The newest agreement whose settings are still being saved. */
  pendingAgreementId: string | undefined;
};

/** Whether `summary` was agreed to for exactly the settings in `draft`. */
function _isAgreementForDraft(
  options: Readonly<{
    summary: AgreedRunSummary;
    draft: AddressSettingsDraft;
  }>,
): boolean {
  const { draft, summary } = options;
  const { expectedBinding } = summary;
  return (
    draft.language === expectedBinding.language &&
    !isChangingAddressSettings({ draft, saved: expectedBinding })
  );
}

function _changeDraft(
  options: Readonly<{ current: StepsState; draft: AddressSettingsDraft }>,
): StepsState {
  const { current, draft } = options;
  return {
    page: "summary" in current.page ? { step: "chooseAddress" } : current.page,
    draft,
    pendingAgreementId: undefined,
  };
}

/** Waits for the save of `agreementId`, and no longer for an earlier one. */
function _beginAgreement(
  options: Readonly<{ current: StepsState; agreementId: string }>,
): StepsState {
  const { agreementId, current } = options;
  return current.page.step === "checkAndAgree"
    ? { ...current, pendingAgreementId: agreementId }
    : current;
}

function _completeAgreement(
  options: Readonly<{ current: StepsState; summary: AgreedRunSummary }>,
): StepsState {
  const { current, summary } = options;
  return summary.agreementId === current.pendingAgreementId &&
    _isAgreementForDraft({ summary, draft: current.draft })
    ? {
        ...current,
        page: { step: "preview", summary },
        pendingAgreementId: undefined,
      }
    : current;
}

/** Shows `step` for the agreement in force, or stays when there is none. */
function _moveWithinAgreement(
  options: Readonly<{ current: StepsState; step: "preview" | "run" }>,
): StepsState {
  const { current, step } = options;
  return "summary" in current.page
    ? { ...current, page: { step, summary: current.page.summary } }
    : current;
}

/** The moves between pages, for whoever holds the state. */
function _createMoves(
  setState: Dispatch<SetStateAction<StepsState>>,
): Omit<FindLocationsSteps, "page" | "draft"> {
  const showPageBeforeAgreement = (step: "chooseAddress" | "checkAndAgree") => {
    setState((current) => {
      return { ...current, page: { step }, pendingAgreementId: undefined };
    });
  };
  const showPageWithinAgreement = (step: "preview" | "run") => {
    setState((current) => {
      return _moveWithinAgreement({ current, step });
    });
  };
  return {
    changeDraft: (draft) => {
      setState((current) => {
        return _changeDraft({ current, draft });
      });
    },
    goToCheckAndAgree: () => {
      showPageBeforeAgreement("checkAndAgree");
    },
    beginAgreement: () => {
      const agreementId = uuid();
      setState((current) => {
        return _beginAgreement({ current, agreementId });
      });
      return agreementId;
    },
    completeAgreement: (summary) => {
      setState((current) => {
        return _completeAgreement({ current, summary });
      });
    },
    goToRun: () => {
      showPageWithinAgreement("run");
    },
    goBackToChooseAddress: () => {
      showPageBeforeAgreement("chooseAddress");
    },
    goBackToPreview: () => {
      showPageWithinAgreement("preview");
    },
  };
}

/**
 * Holds which page of Find locations is showing and the address settings
 * being chosen, for the window that renders the four pages. The preview and
 * run pages share one agreed summary, so going back from the run returns to
 * the same preview without reading the data again.
 */
export function useFindLocationsSteps(
  options: Readonly<{
    initialDraft: AddressSettingsDraft;
    initialStep: "chooseAddress" | "checkAndAgree";
  }>,
): FindLocationsSteps {
  const [state, setState] = useState<StepsState>({
    page: { step: options.initialStep },
    draft: options.initialDraft,
    pendingAgreementId: undefined,
  });
  return { page: state.page, draft: state.draft, ..._createMoves(setState) };
}
