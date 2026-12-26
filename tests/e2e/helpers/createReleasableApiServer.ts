import http from "node:http";
import https from "node:https";

type MainTable = "present" | "missing" | "unreachable";

const MISSING_TABLE_ANSWER = JSON.stringify({
  code: "PGRST205",
  details: null,
  hint: null,
  message: "Could not find the table 'public.dashboards' in the schema cache",
});

/**
 * What the release that renames the main table also renames: the plan's limit
 * on every signed-in page load, and the app's name in a person's roles. The
 * version that is still open fails on these before it reads the main table.
 */
function _renameWithMainTable(answerText: string): string {
  return answerText
    .replaceAll("max_shareable_dashboards_allowed", "max_shareable_renamed")
    .replaceAll('"dashboards"', '"renamed"');
}

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
} as const;

type ForwardApiRequestOptions = {
  request: http.IncomingMessage;
  response: http.ServerResponse;
  target: URL;
  upstreamAgent: http.Agent | https.Agent;
  upstreamProtocol: string;
  isRenamed: boolean;
};

function _pipeUpstreamAnswer(
  options: Readonly<{
    answer: http.IncomingMessage;
    response: http.ServerResponse;
    isRenamed: boolean;
  }>,
): void {
  const { answer, response, isRenamed } = options;
  answer.once("error", () => {
    response.destroy();
  });
  if (!isRenamed) {
    response.writeHead(answer.statusCode ?? 502, answer.headers);
    answer.pipe(response);
    return;
  }
  delete answer.headers["content-length"];
  answer.setEncoding("utf8");
  let body = "";
  answer.on("data", (chunk: string) => {
    body = `${body}${chunk}`;
  });
  answer.on("end", () => {
    response.writeHead(answer.statusCode ?? 502, answer.headers);
    response.end(_renameWithMainTable(body));
  });
}

function _forwardApiRequest(options: Readonly<ForwardApiRequestOptions>): void {
  const {
    request,
    response,
    target,
    upstreamAgent,
    upstreamProtocol,
    isRenamed,
  } = options;
  const forwarded = (
    upstreamProtocol === "https:" ? https.request : http.request
  )(
    target,
    {
      agent: upstreamAgent,
      method: request.method,
      headers: {
        ...request.headers,
        host: target.host,
        // A compressed answer could not be read here.
        ...(isRenamed ? { "accept-encoding": "identity" } : {}),
      },
    },
    (answer) => {
      _pipeUpstreamAnswer({ answer, response, isRenamed });
    },
  );
  forwarded.on("error", () => {
    response.destroy();
  });
  response.once("close", () => {
    if (!response.writableFinished) {
      forwarded.destroy();
    }
  });
  request.pipe(forwarded);
}

function _writeMissingTableResponse(response: http.ServerResponse): void {
  response.writeHead(404, {
    ...CORS_HEADERS,
    "content-type": "application/json; charset=utf-8",
  });
  response.end(MISSING_TABLE_ANSWER);
}

function _createApiServer(
  options: Readonly<{
    getMainTable: () => MainTable;
    upstreamAgent: http.Agent | https.Agent;
    upstreamOrigin: string;
    upstreamProtocol: string;
  }>,
): http.Server {
  const { getMainTable, upstreamAgent, upstreamOrigin, upstreamProtocol } =
    options;
  return http.createServer((request, response) => {
    const target = new URL(request.url ?? "/", upstreamOrigin);
    if (target.origin !== upstreamOrigin) {
      response.writeHead(400).end();
      return;
    }
    const mainTable = getMainTable();
    const isMainTable = target.pathname === "/rest/v1/dashboards";
    if (isMainTable && mainTable === "unreachable") {
      request.socket.destroy();
      return;
    }
    if (
      isMainTable &&
      mainTable === "missing" &&
      request.method !== "OPTIONS"
    ) {
      _writeMissingTableResponse(response);
      return;
    }
    const isRenamed =
      mainTable === "missing" && target.pathname.startsWith("/rest/v1/");
    _forwardApiRequest({
      request,
      response,
      target,
      upstreamAgent,
      upstreamProtocol,
      isRenamed,
    });
  });
}

/** Creates a loopback-only proxy for a releasable app test server. */
export function createReleasableApiServer(
  options: Readonly<{ upstreamUrl: string; getMainTable: () => MainTable }>,
): { server: http.Server; close: () => Promise<void> } {
  const upstream = URL.parse(options.upstreamUrl);
  if (
    upstream === null ||
    !["http:", "https:"].includes(upstream.protocol) ||
    !["127.0.0.1", "localhost", "[::1]"].includes(upstream.hostname)
  ) {
    throw new Error("Expected an HTTP or HTTPS loopback upstream");
  }
  const upstreamAgent =
    upstream.protocol === "https:" ? new https.Agent() : new http.Agent();
  const server = _createApiServer({
    getMainTable: options.getMainTable,
    upstreamAgent,
    upstreamOrigin: upstream.origin,
    upstreamProtocol: upstream.protocol,
  });
  return {
    server,
    close: () => {
      return new Promise((resolve) => {
        upstreamAgent.destroy();
        server.close(() => {
          resolve();
        });
        server.closeAllConnections();
      });
    },
  };
}
