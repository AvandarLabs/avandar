import { corsHeaders } from "@sbfn/_shared/cors.ts";
import {
  BAD_GATEWAY,
  NO_CONTENT,
  SERVICE_UNAVAILABLE,
} from "@sbfn/_shared/httpCodes.ts";

/**
 * How long the job server gets to accept a wake. Covers a stopped Fly
 * machine starting up.
 */
const WAKE_TIMEOUT_MS = 10_000;

/** Matches `readJobServerEnv` so both sides enforce the same minimum length. */
const MIN_JOB_SERVER_SECRET_LENGTH = 16;

type GetEnv = (name: string) => string | undefined;

type JobServerTarget = { serverUrl: string; serverSecret: string };

function _readSetting(
  options: Readonly<{ getEnv: GetEnv; name: string }>,
): string | undefined {
  const value = options.getEnv(options.name)?.trim();
  return value ? value : undefined;
}

function _jsonErrorResponse(
  options: Readonly<{ message: string; status: number }>,
): Response {
  return new Response(JSON.stringify({ error: options.message }), {
    status: options.status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/**
 * Reads the job server URL and shared secret from `getEnv`, or returns
 * `undefined` when either is missing or the trimmed secret is shorter than 16
 * characters. Used by `wakeJobServer` before sending a wake request.
 */
export function readJobServerTarget(
  getEnv: GetEnv,
): JobServerTarget | undefined {
  const serverUrl = _readSetting({ getEnv, name: "AVA_JOB_SERVER_URL" });
  const serverSecret = _readSetting({ getEnv, name: "AVA_JOB_SERVER_SECRET" });
  if (
    !serverUrl ||
    !serverSecret ||
    serverSecret.length < MIN_JOB_SERVER_SECRET_LENGTH
  ) {
    return undefined;
  }
  return { serverUrl, serverSecret };
}

/**
 * Asks the job server to look for queued jobs. Called by `JobsRoutes` for
 * `POST /jobs/wake`: answers 204 once accepted, 503 when unconfigured, and
 * 502 when the job server refuses or cannot be reached. Never puts the
 * secret in a response or a log.
 */
export async function wakeJobServer(
  options: Readonly<{ getEnv: GetEnv; fetchImpl: typeof fetch }>,
): Promise<Response> {
  const target = readJobServerTarget(options.getEnv);
  if (!target) {
    return _jsonErrorResponse({
      message: "The job server is not configured.",
      status: SERVICE_UNAVAILABLE,
    });
  }
  try {
    const wakeUrl = new URL("/wake", target.serverUrl);
    if (wakeUrl.protocol !== "http:" && wakeUrl.protocol !== "https:") {
      throw new TypeError("Unsupported job server URL protocol.");
    }
    if (wakeUrl.username !== "" || wakeUrl.password !== "") {
      throw new TypeError("Job server URL must not include credentials.");
    }
    const response = await options.fetchImpl(wakeUrl.toString(), {
      method: "POST",
      headers: { authorization: `Bearer ${target.serverSecret}` },
      redirect: "manual",
      signal: AbortSignal.timeout(WAKE_TIMEOUT_MS),
    });
    await response.body?.cancel();
    if (!response.ok) {
      console.error("The job server refused a wake", {
        status: response.status,
      });
      return _jsonErrorResponse({
        message: "The job server could not be woken.",
        status: BAD_GATEWAY,
      });
    }
    return new Response(null, { status: NO_CONTENT, headers: corsHeaders });
  } catch (error) {
    console.error("The job server could not be reached", {
      errorName: error instanceof Error ? error.name : typeof error,
    });
    return _jsonErrorResponse({
      message: "The job server could not be woken.",
      status: BAD_GATEWAY,
    });
  }
}
