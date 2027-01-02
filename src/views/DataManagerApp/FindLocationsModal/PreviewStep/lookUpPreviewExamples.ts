import { prop } from "@avandar/utils";
import { GeocodeRequestError } from "$/ServerApiClient";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import { Logger } from "@/utils/Logger";
import { firstLookupText } from "@/views/DataManagerApp/FindLocationsModal/chainLookups/chainLookupHelpers";
import {
  MAX_PREVIEW_TEXT_LENGTH,
  SAMPLE_ADDRESS_COUNT,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.constants";
import { makePreviewResultFromChainAndCandidate } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewResultFromChainAndCandidate/makePreviewResultFromChainAndCandidate";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type {
  FindLocationsServices,
  RunSummary,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { PreviewResult } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewResultFromChainAndCandidate/makePreviewResultFromChainAndCandidate";
import type { GeocodeCandidate } from "@sbfn/geocode/GeocoderProvider.types";

/** How long the whole preview may take. The server gives up sooner. */
const PREVIEW_TIME_LIMIT_MS = 20_000;

const TOO_MANY_REQUESTS_STATUS = 429;

/**
 * How the preview's lookups ended: with something to show for each example,
 * or `failed` when none of the examples sent got an answer.
 */
export type PreviewOutcome =
  | { status: "ready"; results: readonly PreviewResult[] }
  | { status: "failed"; isRateLimited: boolean };

type SearchAnswer =
  | { kind: "answered"; topCandidate: GeocodeCandidate | undefined }
  | { kind: "failed"; httpStatus: number | undefined };

type LookUpOptions = Readonly<{
  /** What the person agreed to send. */
  summary: Pick<RunSummary, "chains" | "countryCode" | "language">;
  searchAddress: FindLocationsServices["searchAddress"];
  signal: AbortSignal;
}>;

/** Looks one text up once. Never rejects. */
async function _search(
  options: LookUpOptions & Readonly<{ text: string }>,
): Promise<SearchAnswer> {
  const { searchAddress, signal, summary, text } = options;
  const { countryCode, language } = summary;
  try {
    const candidates = await runUntilAborted({
      signal,
      operation: () => {
        return searchAddress({ signal, text, countryCode, language });
      },
    });
    return { kind: "answered", topCandidate: candidates[0] };
  } catch (error) {
    const isRequestError = error instanceof GeocodeRequestError;
    return {
      kind: "failed",
      httpStatus: isRequestError ? error.status : undefined,
    };
  }
}

/** Looks up every text at once, and gives up on the slow ones together. */
async function _searchAll(
  options: LookUpOptions & Readonly<{ texts: readonly string[] }>,
): Promise<Map<string, SearchAnswer>> {
  const timeLimit = new AbortController();
  const timer = setTimeout(() => {
    timeLimit.abort();
  }, PREVIEW_TIME_LIMIT_MS);
  const signal = AbortSignal.any([options.signal, timeLimit.signal]);
  const answers = await Promise.all(
    options.texts.map(async (text) => {
      return [text, await _search({ ...options, signal, text })] as const;
    }),
  );
  clearTimeout(timer);
  return new Map(answers);
}

/** The distinct texts to send, without those the search would refuse. */
function _getTextsToSend(chains: readonly GeocodeChain[]): string[] {
  const texts = new Set(
    chains.map((chain) => {
      return firstLookupText(chain);
    }),
  );
  return [...texts].filter((text) => {
    return text.trim().length <= MAX_PREVIEW_TEXT_LENGTH;
  });
}

function _makeResult(
  options: Readonly<{
    chain: GeocodeChain;
    answer: SearchAnswer | undefined;
  }>,
): PreviewResult {
  const { answer, chain } = options;
  if (answer?.kind === "answered") {
    return makePreviewResultFromChainAndCandidate({
      chain,
      topCandidate: answer.topCandidate,
    });
  }
  return {
    kind: answer === undefined ? "tooLong" : "lookupFailed",
    addressKey: chain.addressKey,
    sampleText: firstLookupText(chain),
  };
}

/**
 * Looks up the first five agreed addresses in the agreed country and
 * language, for the "Preview" page. Each distinct text is sent once and
 * never again, even after a failure, so an agreement costs at most five
 * searches. These do not use the workspace's monthly lookups. Never rejects.
 */
export async function lookUpPreviewExamples(
  options: LookUpOptions,
): Promise<PreviewOutcome> {
  const chains = options.summary.chains.slice(0, SAMPLE_ADDRESS_COUNT);
  const answerByText = await _searchAll({
    ...options,
    texts: _getTextsToSend(chains),
  });
  const failures = [...answerByText.values()].filter((answer) => {
    return answer.kind === "failed";
  });
  const httpStatuses = failures.map(prop("httpStatus"));
  if (failures.length > 0 && !options.signal.aborted) {
    Logger.warn("Could not look up every preview example", { httpStatuses });
  }
  if (failures.length > 0 && failures.length === answerByText.size) {
    return {
      status: "failed",
      isRateLimited: httpStatuses.includes(TOO_MANY_REQUESTS_STATUS),
    };
  }
  const results = chains.map((chain) => {
    const answer = answerByText.get(firstLookupText(chain));
    return _makeResult({ chain, answer });
  });
  return { status: "ready", results };
}
