import type {
  OfflineGateContextLike,
  OfflineGateRequestLike,
  OfflineGateRouteLike,
  OfflineSupabaseGate,
} from "../syncTestHost.types";

type CachedGateResponse = {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
};

const STRIPPED_GATE_HEADERS = new Set([
  "content-encoding",
  "content-length",
  "transfer-encoding",
]);

const COMMENT_TABLES: readonly string[] = ["comments", "comment_reactions"];

type SaveRequestBody = {
  p_request?: { changes?: ReadonlyArray<{ table: string }> };
};

/** Every save has the same path, so only its body names the changed tables. */
function _isCommentSave(request: OfflineGateRequestLike): boolean {
  const body = request.postData();
  if (body === null) {
    return false;
  }
  const { p_request: save } = JSON.parse(body) as SaveRequestBody;
  return (save?.changes ?? []).some(({ table }) => {
    return COMMENT_TABLES.includes(table);
  });
}

function _classifySupabaseRequest(
  request: OfflineGateRequestLike,
): "comment" | "activity" | "meta" {
  const { pathname } = new URL(request.url());
  if (pathname.endsWith("/rpc/sync_apply")) {
    return _isCommentSave(request) ? "comment" : "meta";
  }
  const isComment = COMMENT_TABLES.some((table) => {
    return pathname.includes(`/${table}`);
  });
  if (isComment) {
    return "comment";
  }
  const isActivity =
    pathname.includes("/activity_events") ||
    pathname.includes("/rpc/rpc_activity_events__get_case_page");
  return isActivity ? "activity" : "meta";
}

function _sanitizeGateHeaders(
  headers: Readonly<Record<string, string>>,
): Record<string, string> {
  return Object.entries(headers).reduce<Record<string, string>>(
    (acc, [key, value]) => {
      if (!STRIPPED_GATE_HEADERS.has(key.toLowerCase())) {
        acc[key] = value;
      }
      return acc;
    },
    {},
  );
}

async function _onBlockedGateRoute(options: {
  route: OfflineGateRouteLike;
  startupCache: ReadonlyMap<string, CachedGateResponse>;
  escapedComments: string[];
  escapedActivity: string[];
}): Promise<void> {
  const req = options.route.request();
  const method = req.method().toUpperCase();
  const pathname = new URL(req.url()).pathname;
  const kind = _classifySupabaseRequest(req);
  switch (kind) {
    case "comment":
      options.escapedComments.push(`${method} ${pathname}`);
      await options.route.abort("internetdisconnected");
      return;
    case "activity":
      options.escapedActivity.push(`${method} ${pathname}`);
      await options.route.abort("internetdisconnected");
      return;
    case "meta": {
      const isRead = method === "GET" || method === "HEAD";
      const cached = isRead
        ? options.startupCache.get(`${method} ${req.url()}`)
        : undefined;
      await (cached
        ? options.route.fulfill(cached)
        : options.route.abort("internetdisconnected"));
      return;
    }
  }
  void (kind satisfies never);
}

async function _onOnlineGateRoute(options: {
  route: OfflineGateRouteLike;
  startupCache: Map<string, CachedGateResponse>;
}): Promise<void> {
  const req = options.route.request();
  const method = req.method().toUpperCase();
  const response = await options.route.fetch();
  const status = response.status();
  const fulfilled: CachedGateResponse = {
    status,
    headers: _sanitizeGateHeaders(response.headers()),
    body: await response.body(),
  };
  const isRead = method === "GET" || method === "HEAD";
  const isCacheable = status >= 200 && status < 400;
  if (isRead && isCacheable && _classifySupabaseRequest(req) === "meta") {
    options.startupCache.set(`${method} ${req.url()}`, fulfilled);
  }
  await options.route.fulfill(fulfilled);
}

/**
 * Captures read-only route metadata while online, then blocks upstream Supabase
 * while offline so a restarted page opens without reaching Supabase while the
 * loopback sync host stays reachable.
 */
export async function installOfflineSupabaseGate(options: {
  context: OfflineGateContextLike;
  supabaseOrigin: string;
}): Promise<OfflineSupabaseGate> {
  const startupCache = new Map<string, CachedGateResponse>();
  const escapedComments: string[] = [];
  const escapedActivity: string[] = [];
  let isBlocked = false;

  await options.context.route(`${options.supabaseOrigin}/**`, async (route) => {
    if (isBlocked) {
      await _onBlockedGateRoute({
        route,
        startupCache,
        escapedComments,
        escapedActivity,
      });
      return;
    }
    await _onOnlineGateRoute({ route, startupCache });
  });

  return {
    block: () => {
      isBlocked = true;
    },
    unblock: () => {
      isBlocked = false;
    },
    escapedComments,
    escapedActivity,
  };
}
