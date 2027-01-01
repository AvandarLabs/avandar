import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useFindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import { lookUpPreviewExamples } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/lookUpPreviewExamples";
import type {
  AgreedRunSummary,
  FindLocationsServices,
  SavedAddressSettings,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { PreviewOutcome } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/lookUpPreviewExamples";
import type { RefObject } from "react";

/**
 * Why nothing may be looked up until the person agrees again.
 *
 * - `notAgreed`: nobody agreed in this session. The session an earlier
 *   agreement was made in has ended.
 * - `settingsChanged`: the address settings were saved again elsewhere.
 */
type AgreementEnding = { status: "notAgreed" } | { status: "settingsChanged" };

/** Where the preview's lookups stand. */
export type PreviewLookupsState =
  | AgreementEnding
  | { status: "lookingUp" }
  | PreviewOutcome;

/** An outcome, and the agreement it was looked up for. */
type PreviewAnswer = {
  agreementId: string;
  outcome: PreviewOutcome | AgreementEnding;
};

/** Undefined while `agreed` still holds in the session of `services`. */
function _getAgreementEnding(
  options: Readonly<{
    agreed: AgreedRunSummary | undefined;
    saved: SavedAddressSettings | null;
    services: FindLocationsServices;
  }>,
): AgreementEnding | undefined {
  const { agreed, saved, services } = options;
  if (agreed === undefined || agreed.services !== services) {
    return { status: "notAgreed" };
  }
  // Settings read before the agreement's own save may still show for a
  // moment, and those are older. Both times are the server's own UTC text,
  // which sorts by time. A `Date` would drop the microseconds that tell two
  // quick saves apart.
  return saved !== null && saved.updatedAt > agreed.expectedBinding.updatedAt
    ? { status: "settingsChanged" }
    : undefined;
}

/** Looks the examples up, or sends nothing when this agreement already did. */
async function _lookUpOnce(
  options: Readonly<{
    agreed: AgreedRunSummary;
    lastSentAgreementIdRef: RefObject<string | undefined>;
    signal: AbortSignal;
  }>,
): Promise<PreviewAnswer> {
  const { agreed, lastSentAgreementIdRef, signal } = options;
  const { agreementId, services } = agreed;
  if (lastSentAgreementIdRef.current === agreementId) {
    // Newer settings ended the agreement. Removing them does not revive it.
    return { agreementId, outcome: { status: "settingsChanged" } };
  }
  lastSentAgreementIdRef.current = agreementId;
  const outcome = await lookUpPreviewExamples({
    summary: agreed,
    searchAddress: services.searchAddress,
    signal,
  });
  return { agreementId, outcome };
}

/**
 * Looks up the first five agreed addresses for the "Preview" page, once per
 * agreement. Call it from the component that stays mounted while the pages
 * change, so coming back from the run shows the same matches and sends
 * nothing. Pass undefined while there is no agreement: that stops lookups
 * still open and forgets their matches. So does unmounting, and so does a
 * session other than the one the person agreed in.
 *
 * It uses component state instead of a query, because the query cache would
 * keep the addresses after the window closes.
 */
export function usePreviewLookups(
  agreed: AgreedRunSummary | undefined,
): PreviewLookupsState {
  const { saved, services } = useFindLocationsContext();
  const [answer, setAnswer] = useState<PreviewAnswer | undefined>(undefined);
  const lastSentAgreementIdRef = useRef<string | undefined>(undefined);
  const ending = _getAgreementEnding({ agreed, saved, services });
  const agreementId = ending === undefined ? agreed?.agreementId : undefined;

  const startLookups = useEffectEvent(async (signal: AbortSignal) => {
    if (agreed === undefined) {
      return;
    }
    const nextAnswer = await _lookUpOnce({
      agreed,
      lastSentAgreementIdRef,
      signal,
    });
    if (!signal.aborted) {
      setAnswer(nextAnswer);
    }
  });

  useEffect(() => {
    if (agreementId === undefined) {
      return undefined;
    }
    const controller = new AbortController();
    void startLookups(controller.signal);
    return () => {
      controller.abort();
      setAnswer(undefined);
    };
  }, [agreementId]);

  if (ending !== undefined) {
    return ending;
  }
  return answer !== undefined && answer.agreementId === agreementId
    ? answer.outcome
    : { status: "lookingUp" };
}
