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
 * Where the preview's lookups stand. `settingsChanged` means the address
 * settings were saved again elsewhere, which ends the agreement.
 */
export type PreviewLookupsState =
  | { status: "lookingUp" }
  | { status: "settingsChanged" }
  | PreviewOutcome;

/** An outcome, and the agreement and session it was looked up for. */
type PreviewAnswer = {
  agreementId: string;
  services: FindLocationsServices;
  outcome: PreviewOutcome;
};

/**
 * Whether `saved` is newer than what the person agreed to. Settings read
 * before the agreement's own save may still show for a moment, and those are
 * older.
 */
function _wereSettingsSavedAgain(
  options: Readonly<{
    agreed: AgreedRunSummary;
    saved: SavedAddressSettings | null;
  }>,
): boolean {
  const { agreed, saved } = options;
  // Both are the server's own UTC text, which sorts by time. A `Date` would
  // drop the microseconds that tell two quick saves apart.
  return saved !== null && saved.updatedAt > agreed.expectedBinding.updatedAt;
}

/**
 * Looks the examples up, or fails without sending anything when this
 * agreement already sent them. That happens when a new session starts, which
 * nobody agreed in.
 */
async function _lookUpOnce(
  options: Readonly<{
    agreed: AgreedRunSummary;
    lastSentAgreementIdRef: RefObject<string | undefined>;
    services: FindLocationsServices;
    signal: AbortSignal;
  }>,
): Promise<PreviewAnswer> {
  const { agreed, lastSentAgreementIdRef, services, signal } = options;
  const { agreementId } = agreed;
  if (lastSentAgreementIdRef.current === agreementId) {
    const outcome = { status: "failed", isRateLimited: false } as const;
    return { agreementId, services, outcome };
  }
  lastSentAgreementIdRef.current = agreementId;
  const outcome = await lookUpPreviewExamples({
    summary: agreed,
    searchAddress: services.searchAddress,
    signal,
  });
  return { agreementId, services, outcome };
}

/**
 * Looks up the first five agreed addresses for the "Preview" page, once per
 * agreement. Call it from the component that stays mounted while the pages
 * change, so coming back from the run shows the same matches and sends
 * nothing. Pass undefined while there is no agreement: that stops lookups
 * still open and forgets their matches, and so does unmounting.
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
  const hasEnded =
    agreed !== undefined && _wereSettingsSavedAgain({ agreed, saved });
  const agreementId = hasEnded ? undefined : agreed?.agreementId;

  const startLookups = useEffectEvent(async (signal: AbortSignal) => {
    if (agreed === undefined) {
      return;
    }
    const nextAnswer = await _lookUpOnce({
      agreed,
      lastSentAgreementIdRef,
      services,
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
    // `services` is listed because a new session must end these lookups.
  }, [agreementId, services]);

  if (hasEnded) {
    return { status: "settingsChanged" };
  }
  return answer?.agreementId === agreementId && answer?.services === services
    ? answer.outcome
    : { status: "lookingUp" };
}
