import type { GoogleDriveFetch } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveClient.types.ts";

/** Synthetic Google Drive file identifier shared across client tests. */
export const FILE_ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";

/** Synthetic OAuth bearer token shared across GoogleDriveClient tests. */
export const ACCESS_TOKEN = "ya29.test-access-token";

/** Sample XLSX workbook header bytes returned by mocked exports. */
export const WORKBOOK_BYTES = Uint8Array.from([
  0x50, 0x4b, 0x03, 0x04, 0x00, 0xff,
]) as Uint8Array<ArrayBuffer>;

/** One request recorded by `makeRecordingFetch`. */
export type RecordedDriveRequest = {
  url: string;
  headers: Record<string, string>;
};

/**
 * A transport that records every request and answers from a queue.
 *
 * The queue is what makes the call-ordering assertions possible: an export
 * issues two requests, and pairing the recorded order against the responses
 * consumed shows which one went first.
 */
export function makeRecordingFetch(responses: readonly Response[]): {
  driveFetch: GoogleDriveFetch;
  requests: RecordedDriveRequest[];
} {
  const requests: RecordedDriveRequest[] = [];
  const queue = [...responses];

  return {
    requests,
    driveFetch: async (url, init) => {
      requests.push({ url, headers: { ...init.headers } });
      const response = queue.shift();
      if (!response) {
        throw new Error(`No queued response for request to ${url}`);
      }
      return response;
    },
  };
}

/** Builds a JSON Response carrying a Drive `version` payload. */
export function makeVersionResponse(version: string): Response {
  return new Response(JSON.stringify({ version }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

/** Builds a raw binary Response carrying XLSX workbook bytes. */
export function makeWorkbookResponse(
  bytes: Uint8Array<ArrayBuffer> = WORKBOOK_BYTES,
): Response {
  return new Response(bytes, { status: 200 });
}

/** Builds a Drive JSON error Response with an optional error reason. */
export function makeDriveErrorResponse(
  status: number,
  reason?: string,
): Response {
  const body =
    reason === undefined
      ? JSON.stringify({ error: { code: status } })
      : JSON.stringify({
          error: { code: status, errors: [{ domain: "global", reason }] },
        });
  return new Response(body, {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
