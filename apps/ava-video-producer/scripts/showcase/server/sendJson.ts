import type { ServerResponse } from "node:http";

/**
 * Writes a JSON response with its status and `no-store` caching. The showcase
 * API routes send every JSON answer through it, so the headers stay the same.
 */
export function sendJson(
  options: Readonly<{
    response: ServerResponse;
    status: number;
    body: unknown;
  }>,
): void {
  options.response
    .writeHead(options.status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    })
    .end(JSON.stringify(options.body));
}
