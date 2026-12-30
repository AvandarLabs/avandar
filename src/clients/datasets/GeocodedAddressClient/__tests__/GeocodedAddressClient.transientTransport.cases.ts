import { HttpClientError } from "$/utils/HttpClientFactory/HttpClientError";
import { FICTION } from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";

/** Tuple describing one positive transient transport classification case. */
export type TransientTransportCase = readonly [
  string,
  unknown,
  boolean,
  string,
];

/** Tuple describing one non-transient error classification case. */
export type NonTransientTransportCase = readonly [
  string,
  unknown,
  boolean,
  string?,
];

/** Builds a `DOMException` carrying `TimeoutError`. */
export function makeTimeoutError(message: string): DOMException {
  return new DOMException(message, "TimeoutError");
}

/** Builds a `DOMException` carrying `AbortError`. */
export function makeAbortError(message: string): DOMException {
  return new DOMException(message, "AbortError");
}

/** Builds a `TypeError` whose `.cause` carries a Node network error code. */
export function makeNodeNetworkError(code: string): TypeError {
  const cause = Object.assign(
    new Error(`connect ${code} ${FICTION.addressText}`),
    { code },
  );
  return new TypeError(`fetch failed ${FICTION.matchedLabel}`, { cause });
}

/** Builds an `Error` with optional `code` and numeric `status` properties. */
export function makeCodedError(
  options: Readonly<{ message: string; code?: string; status?: number }>,
): Error {
  return Object.assign(new Error(options.message), {
    ...(options.code !== undefined ? { code: options.code } : {}),
    ...(options.status !== undefined ? { status: options.status } : {}),
  });
}

/** Positive initial-page transient transport loss cases. */
export const TRANSIENT_TRANSPORT_CASES: readonly TransientTransportCase[] = [
  [
    "DOMException TimeoutError",
    makeTimeoutError(`Timed out reading ${FICTION.addressText}`),
    true,
    "timeout",
  ],
  [
    "ETIMEDOUT error code",
    makeCodedError({
      message: `ETIMEDOUT ${FICTION.addressText}`,
      code: "ETIMEDOUT",
    }),
    true,
    "timeout",
  ],
  [
    "UND_ERR_CONNECT_TIMEOUT cause code",
    makeNodeNetworkError("UND_ERR_CONNECT_TIMEOUT"),
    true,
    "timeout",
  ],
  [
    "HttpClientError network kind",
    new HttpClientError({ kind: "network", method: "GET" }),
    true,
    "network",
  ],
  [
    "TypeError fetch failed with ECONNREFUSED cause",
    makeNodeNetworkError("ECONNREFUSED"),
    true,
    "network",
  ],
  [
    "TypeError fetch failed with ENETUNREACH cause",
    makeNodeNetworkError("ENETUNREACH"),
    true,
    "network",
  ],
  [
    "Chrome Failed to fetch TypeError while offline",
    new TypeError(`Failed to fetch: ${FICTION.addressText}`),
    false,
    "offline",
  ],
  [
    "Safari Load failed TypeError while offline",
    new TypeError("Load failed"),
    false,
    "offline",
  ],
  [
    "Firefox NetworkError TypeError while offline",
    new TypeError("NetworkError when attempting to fetch resource."),
    false,
    "offline",
  ],
  [
    "Node fetch failed TypeError while offline",
    new TypeError("fetch failed"),
    false,
    "offline",
  ],
];

/** Negative cases that must never be classified as transient transport loss. */
export const NON_TRANSIENT_TRANSPORT_CASES: readonly NonTransientTransportCase[] =
  [
    [
      "unknown generic Error while offline",
      new Error(`Unknown failure ${FICTION.addressText}`),
      false,
    ],
    [
      "plain Error mimicking fetch message while offline",
      new Error("Failed to fetch"),
      false,
    ],
    [
      "online TypeError Failed to fetch without offline signal or code",
      new TypeError("Failed to fetch"),
      true,
    ],
    [
      "programming TypeError while offline",
      new TypeError("Cannot read properties of undefined"),
      false,
    ],
    [
      "AbortError DOMException while offline",
      makeAbortError(`Aborted ${FICTION.addressText}`),
      false,
    ],
    [
      "fetch TypeError caused by AbortError while offline",
      new TypeError("Failed to fetch", { cause: makeAbortError("cancelled") }),
      false,
    ],
    [
      "ABORT_ERR coded error while offline",
      makeCodedError({ message: "aborted", code: "ABORT_ERR" }),
      false,
    ],
    [
      "Postgres 42501 permission denied while offline",
      makeCodedError({
        message: `denied ${FICTION.addressText}`,
        code: "42501",
      }),
      false,
      "42501",
    ],
    [
      "PostgREST PGRST301 JWT error while offline",
      makeCodedError({ message: "JWT expired", code: "PGRST301" }),
      false,
      "PGRST301",
    ],
    [
      "PostgREST PGRST302 JWT error while offline",
      makeCodedError({ message: "JWT missing", code: "PGRST302" }),
      false,
      "PGRST302",
    ],
    [
      "PostgREST PGRST303 JWT error while offline",
      makeCodedError({ message: "JWT invalid", code: "PGRST303" }),
      false,
      "PGRST303",
    ],
    [
      "Postgres 57014 statement timeout",
      makeCodedError({ message: "statement timeout", code: "57014" }),
      true,
    ],
    [
      "PostgrestError carrying Failed to fetch text while offline",
      Object.assign(new Error("Failed to fetch"), {
        name: "PostgrestError",
        code: "",
      }),
      false,
    ],
  ];
