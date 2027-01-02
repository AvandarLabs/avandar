import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useFindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import { lookUpPreviewExamples } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/lookUpPreviewExamples";
import type {
  AgreedRunSummary,
  FindLocationsServices,
  SavedAddressSettings,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { PreviewOutcome } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/lookUpPreviewExamples";
import type { RunStartFailure } from "@/views/DataManagerApp/FindLocationsModal/RunStep/useStartLocationsRun";
import type { RefObject } from "react";

/**
 * Why nothing may be looked up until the person agrees again.
 *
 * - `notAgreed`: nobody agreed in this session. The session an earlier
 *   agreement was made in has ended.
 * - `settingsChanged`: the address settings were saved again or removed
 *   elsewhere, or the server refused a start for that.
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

type GetAgreementEndingOptions = {
  agreed: AgreedRunSummary | undefined;
  saved: SavedAddressSettings | undefined;
  services: FindLocationsServices;
  newestSeenAt: string | undefined;

  /** The last agreement the settings ended, which nothing revives. */
  endedAgreementId: string | undefined;
  startFailure: RunStartFailure["kind"] | undefined;
};

/**
 * Undefined while `agreed` still holds in the session of `services`. This is
 * the one decision for both pages that act on an agreement.
 */
function _getAgreementEnding(
  options: Readonly<GetAgreementEndingOptions>,
): AgreementEnding | undefined {
  const { agreed, saved, services, newestSeenAt = "", startFailure } = options;
  if (agreed === undefined || agreed.services !== services) {
    return { status: "notAgreed" };
  }
  // Settings read before the agreement's own save may still show for a
  // moment, and those are older. Both times are the server's own UTC text,
  // which sorts by time. A `Date` would drop the microseconds that tell two
  // quick saves apart.
  const agreedAt = agreed.expectedBinding.updatedAt;
  return agreed.agreementId === options.endedAgreementId ||
    startFailure === "geocoding_settings_changed" ||
    startFailure === "no_binding" ||
    newestSeenAt > agreedAt ||
    (saved === undefined && newestSeenAt === agreedAt)
    ? { status: "settingsChanged" }
    : undefined;
}

/** Why `agreed` no longer holds, from what this component has seen. */
function useAgreementEnding(
  options: Readonly<{
    agreed: AgreedRunSummary | undefined;
    startFailure: RunStartFailure["kind"] | undefined;
  }>,
): AgreementEnding | undefined {
  const { agreed, startFailure } = options;
  const { saved, services } = useFindLocationsContext();
  // The newest save a completed read showed. It is kept, so settings removed
  // or replaced by older ones later do not revive an agreement.
  const [newestSeenAt, setNewestSeenAt] = useState(saved?.updatedAt);
  if (saved !== undefined && saved.updatedAt > (newestSeenAt ?? "")) {
    setNewestSeenAt(saved.updatedAt);
  }
  const [endedAgreementId, setEndedAgreementId] = useState<string>();
  const ending = _getAgreementEnding({
    agreed,
    saved,
    services,
    newestSeenAt,
    endedAgreementId,
    startFailure,
  });
  // Kept during render, so removed settings that return never show the
  // agreement as usable, not even for one render.
  if (
    ending?.status === "settingsChanged" &&
    agreed?.agreementId !== endedAgreementId
  ) {
    setEndedAgreementId(agreed?.agreementId);
  }
  return ending;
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
    // Only an ended agreement could ask again, and it sends nothing.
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
 * still open and forgets their matches. So does unmounting, and so does the
 * agreement ending. Pass why the last start failed, which can end it.
 *
 * It uses component state instead of a query, because the query cache would
 * keep the addresses after the window closes.
 */
export function usePreviewLookups(
  agreed: AgreedRunSummary | undefined,
  startFailure?: RunStartFailure["kind"],
): PreviewLookupsState {
  const [answer, setAnswer] = useState<PreviewAnswer | undefined>(undefined);
  const lastSentAgreementIdRef = useRef<string | undefined>(undefined);
  const ending = useAgreementEnding({ agreed, startFailure });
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

  useEffect(
    function startAgreementLookups() {
      if (agreementId === undefined) {
        return undefined;
      }
      const controller = new AbortController();
      void startLookups(controller.signal);
      return () => {
        controller.abort();
        setAnswer(undefined);
      };
    },
    [agreementId],
  );

  if (ending !== undefined) {
    return ending;
  }
  return answer !== undefined && answer.agreementId === agreementId
    ? answer.outcome
    : { status: "lookingUp" };
}
