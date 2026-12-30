import { getIsOnline } from "@avandar/browser-utils";
import { useContext, useLayoutEffect, useRef, useState } from "react";
import { GeocodeRequestError, SessionExpiredError } from "$/ServerApiClient";
import { APIClient } from "@/clients/APIClient";
import { AddressSearchCooldownContext } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchCooldownContext";
import type { PlaceToolController } from "@/views/GisApp/places/PlaceTool.types";
import type {
  AddressSearchCooldown,
  AddressSearchCooldownState,
} from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchCooldownContext";
import type { AddressSearchCounters } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/addressSearchCounters/addressSearchCounters";
import type {
  GeocodeCandidate,
  GeocodeSearchInput,
} from "@sbfn/geocode/GeocoderProvider.types";

const MIN_SEARCH_LENGTH = 3;
const MAX_SEARCH_LENGTH = 200;
const SLOW_SEARCH_MS = 5000;
const SEARCH_DEADLINE_MS = 30000;
const FALLBACK_RETRY_SECONDS = 5;

/** Feedback for the current search or unsubmitted text. */
export type AddressSearchState =
  | { kind: "idle" }
  | { kind: "invalid"; reason: "length" | "request" }
  | { kind: "pending"; isSlow: boolean }
  | { kind: "success"; candidates: readonly GeocodeCandidate[] }
  | { kind: "offline" }
  | { kind: "timeout" }
  | { kind: "limited"; retryAfterSeconds: number }
  | { kind: "denied"; reason: "session" | "permission" }
  | { kind: "unavailable" };

type SearchOutcome = Exclude<AddressSearchState, { kind: "idle" | "pending" }>;

type SearchAttempt = {
  generation: number;
  controller: AbortController;
  body: Readonly<GeocodeSearchInput>;
  deadlineAt: number;
  slowTimer?: ReturnType<typeof setTimeout>;
  deadlineTimer?: ReturnType<typeof setTimeout>;
};

type SearchSession = {
  generation: number;
  active?: SearchAttempt;
  retryBody?: Readonly<GeocodeSearchInput>;
};

type PublishState = {
  setState: (state: AddressSearchState) => void;
  startCooldown: AddressSearchCooldown["start"];
};

type Options = {
  getBiasBox: PlaceToolController["getBiasBox"];
  lang: string;
  counters: AddressSearchCounters;
};

/** The controls and transient state owned by an address search field. */
type AddressSearch = {
  text: string;
  setText: (text: string) => void;
  submit: () => void;
  /** Repeats the last submission. Returns whether a request started. */
  retry: () => boolean;
  state: AddressSearchState;
  cooldownState: AddressSearchCooldownState;
};

function _getFailureState(error: unknown): SearchOutcome {
  if (error instanceof SessionExpiredError) {
    return { kind: "denied", reason: "session" };
  }
  if (error instanceof GeocodeRequestError) {
    switch (error.status) {
      case 400:
        return { kind: "invalid", reason: "request" };
      case 401:
        return { kind: "denied", reason: "session" };
      case 403:
        return { kind: "denied", reason: "permission" };
      case 429:
        return {
          kind: "limited",
          retryAfterSeconds: error.retryAfterSeconds ?? FALLBACK_RETRY_SECONDS,
        };
      case 504:
        return { kind: "timeout" };
      default:
        break;
    }
  }
  return { kind: "unavailable" };
}

function _isRecoverable(state: SearchOutcome): boolean {
  return (
    state.kind === "offline" ||
    state.kind === "timeout" ||
    state.kind === "limited" ||
    state.kind === "unavailable"
  );
}

function _clearAttempt(session: SearchSession): void {
  clearTimeout(session.active?.slowTimer);
  clearTimeout(session.active?.deadlineTimer);
  session.active = undefined;
}

function _invalidate(session: SearchSession): void {
  const attempt = session.active;
  session.generation++;
  _clearAttempt(session);
  session.retryBody = undefined;
  attempt?.controller.abort();
}

type Settlement = {
  session: SearchSession;
  attempt: SearchAttempt;
  outcome: SearchOutcome;
  publish: PublishState;
};

function _settle({
  session,
  attempt,
  outcome,
  publish,
}: Readonly<Settlement>): void {
  if (session.active?.generation !== attempt.generation) {
    return;
  }
  _clearAttempt(session);
  session.retryBody = _isRecoverable(outcome) ? attempt.body : undefined;
  if (outcome.kind === "limited") {
    publish.startCooldown(outcome.retryAfterSeconds);
  }
  publish.setState(outcome);
}

function _stopAttempt(options: Readonly<Settlement>): void {
  _settle(options);
  options.attempt.controller.abort();
}

function _settleResponse(options: Readonly<Settlement>): void {
  const { session, attempt, outcome } = options;
  if (session.active?.generation !== attempt.generation) {
    return;
  }
  if (outcome.kind === "offline") {
    _stopAttempt(options);
    return;
  }
  if (performance.now() >= attempt.deadlineAt) {
    _stopAttempt({ ...options, outcome: { kind: "timeout" } });
    return;
  }
  _settle(options);
}

function _sendSearch({
  session,
  attempt,
  publish,
}: Omit<Settlement, "outcome">): void {
  void APIClient.post({
    route: "geocode/search",
    body: attempt.body,
    signal: attempt.controller.signal,
  }).then(
    ({ candidates }) => {
      const outcome: SearchOutcome = getIsOnline()
        ? { kind: "success", candidates }
        : { kind: "offline" };
      _settleResponse({ session, attempt, outcome, publish });
    },
    (error: unknown) => {
      const outcome: SearchOutcome = _getFailureState(error);
      _settleResponse({
        session,
        attempt,
        outcome: getIsOnline() ? outcome : { kind: "offline" },
        publish,
      });
    },
  );
}

function _launch({
  session,
  body,
  publish,
}: {
  session: SearchSession;
  body: Readonly<GeocodeSearchInput>;
  publish: PublishState;
}): boolean {
  if (!getIsOnline()) {
    session.retryBody = body;
    publish.setState({ kind: "offline" });
    return false;
  }
  const attempt: SearchAttempt = {
    generation: ++session.generation,
    controller: new AbortController(),
    body,
    deadlineAt: performance.now() + SEARCH_DEADLINE_MS,
  };
  session.active = attempt;
  session.retryBody = undefined;
  publish.setState({ kind: "pending", isSlow: false });
  attempt.slowTimer = setTimeout(() => {
    if (session.active?.generation === attempt.generation) {
      if (performance.now() >= attempt.deadlineAt) {
        _stopAttempt({
          session,
          attempt,
          outcome: { kind: "timeout" },
          publish,
        });
      } else {
        publish.setState({ kind: "pending", isSlow: true });
      }
    }
  }, SLOW_SEARCH_MS);
  attempt.deadlineTimer = setTimeout(() => {
    _stopAttempt({ session, attempt, outcome: { kind: "timeout" }, publish });
  }, SEARCH_DEADLINE_MS);
  _sendSearch({ session, attempt, publish });
  return true;
}

function _isBlocked({
  session,
  cooldown,
}: {
  session: SearchSession;
  cooldown: AddressSearchCooldown;
}): boolean {
  return session.active !== undefined || cooldown.isBlocked();
}

function _submit({
  session,
  text,
  options,
  publish,
}: {
  session: SearchSession;
  text: string;
  options: Options;
  publish: PublishState;
}): void {
  const trimmedText = text.trim();
  if (
    trimmedText.length < MIN_SEARCH_LENGTH ||
    trimmedText.length > MAX_SEARCH_LENGTH
  ) {
    session.retryBody = undefined;
    publish.setState({ kind: "invalid", reason: "length" });
    return;
  }
  const biasBox = options.getBiasBox();
  options.counters.recordAddressAction("submit");
  _launch({
    session,
    body: {
      text: trimmedText,
      lang: options.lang,
      biasBox: biasBox ? { ...biasBox } : undefined,
    },
    publish,
  });
}

function _listenForDisconnection({
  session,
  publish,
}: {
  session: SearchSession;
  publish: PublishState;
}): () => void {
  const onOffline = () => {
    if (session.active) {
      _stopAttempt({
        session,
        attempt: session.active,
        outcome: { kind: "offline" },
        publish,
      });
    }
  };
  window.addEventListener("offline", onOffline);
  return () => {
    window.removeEventListener("offline", onOffline);
    _invalidate(session);
  };
}

function useRequiredCooldown(): AddressSearchCooldown {
  const cooldown = useContext(AddressSearchCooldownContext);
  if (!cooldown) {
    throw new Error("Address search requires a cooldown provider.");
  }
  return cooldown;
}

/**
 * Searches only on an explicit submission. Each field instance belongs to
 * one user, workspace, map and locale, and holds its requests and results in
 * memory until it unmounts. A retry uses the unchanged submission snapshot.
 */
export function useAddressSearch(options: Readonly<Options>): AddressSearch {
  const [text, setText] = useState("");
  const [state, setState] = useState<AddressSearchState>({ kind: "idle" });
  const cooldown = useRequiredCooldown();
  const startCooldown = cooldown.start;
  const session = useRef<SearchSession>({ generation: 0 });
  useLayoutEffect(
    function listenForDisconnection() {
      return _listenForDisconnection({
        session: session.current,
        publish: { setState, startCooldown },
      });
    },
    [startCooldown],
  );
  const publish = { setState, startCooldown };
  return {
    text,
    setText: (value) => {
      _invalidate(session.current);
      cooldown.clearReady();
      setText(value);
      setState({ kind: "idle" });
    },
    submit: () => {
      if (!_isBlocked({ session: session.current, cooldown })) {
        cooldown.clearReady();
        _submit({ session: session.current, text, options, publish });
      }
    },
    retry: () => {
      const { retryBody } = session.current;
      if (!_isBlocked({ session: session.current, cooldown }) && retryBody) {
        cooldown.clearReady();
        options.counters.recordAddressAction("retry");
        return _launch({ session: session.current, body: retryBody, publish });
      }
      return false;
    },
    state,
    cooldownState: cooldown.state,
  };
}
