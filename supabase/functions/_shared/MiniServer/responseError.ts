import { AvaHTTPError } from "@sbfn/_shared/AvaHTTPError.ts";
import { corsHeaders } from "@sbfn/_shared/cors.ts";
import { TOO_MANY_REQUESTS } from "@sbfn/_shared/httpCodes.ts";
import { z, ZodError } from "npm:zod@4";

/** Response error available to mini server callers. */
export function responseError(error: unknown, statusCode: number): Response {
  let errorMessage;
  let errorType;
  let httpCode: number = statusCode;

  if (error instanceof AvaHTTPError) {
    errorMessage = error.message;
    errorType = "AvaHTTPError";
    httpCode = error.httpCode;
  } else if (error instanceof ZodError) {
    errorMessage = z.prettifyError(error);
    errorType = "ZodError";
  } else if (error instanceof Error) {
    errorMessage = error.message;
    errorType = "Error";
  } else {
    errorMessage = String(error);
    errorType = "Unknown";
  }

  console.error(
    "Sending back an error response",
    {
      type: errorType,
      error: errorMessage,
    },
    error,
  );

  const headers = new Headers({
    ...corsHeaders,
    "Content-Type": "application/json",
  });
  if (
    error instanceof AvaHTTPError &&
    httpCode === TOO_MANY_REQUESTS &&
    error.retryAfterSeconds !== undefined &&
    Number.isSafeInteger(error.retryAfterSeconds) &&
    error.retryAfterSeconds >= 0
  ) {
    headers.set("Retry-After", String(error.retryAfterSeconds));
    headers.set("Access-Control-Expose-Headers", "Retry-After");
  }
  return new Response(JSON.stringify({ error: errorMessage }), {
    headers,
    status: httpCode,
  });
}
