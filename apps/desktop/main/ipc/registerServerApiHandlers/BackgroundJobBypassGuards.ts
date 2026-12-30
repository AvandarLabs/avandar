const EDGE_BASE_ORIGIN = "https://edge.invalid";
const EDGE_BASE_URL = `${EDGE_BASE_ORIGIN}/functions/v1/`;
const PERCENT_OCTET_PATTERN = /%[0-9a-f]{2}/i;
const MAX_SEGMENT_DECODE_PASSES = 4;

function _hasAsciiControlChar(value: string): boolean {
  return Array.from(value).some((char) => {
    const code = char.charCodeAt(0);
    return code <= 0x1f || code === 0x7f;
  });
}

function _isUnsafeFunctionSegment(value: string): boolean {
  return (
    value === "." ||
    value === ".." ||
    value.includes("/") ||
    value.includes("\\") ||
    value.includes("?") ||
    value.includes("#") ||
    _hasAsciiControlChar(value)
  );
}

function _isUnsafeParamSegment(value: string): boolean {
  if (
    value === "." ||
    value === ".." ||
    value.includes("\\") ||
    _hasAsciiControlChar(value)
  ) {
    return true;
  }
  return value.split("/").some((part) => {
    return part === "." || part === "..";
  });
}

function _isBlockedGenericRpc(name: unknown): boolean {
  if (typeof name !== "string") {
    return true;
  }
  const normalized = name.trim().toLowerCase();
  if (
    normalized.length === 0 ||
    normalized === "." ||
    normalized === ".." ||
    normalized.includes("..") ||
    /[\\/?#%]/.test(normalized) ||
    _hasAsciiControlChar(name)
  ) {
    return true;
  }
  const dotIndex = normalized.lastIndexOf(".");
  const suffix = dotIndex === -1 ? normalized : normalized.slice(dotIndex + 1);
  return [normalized, suffix].some((candidate) => {
    return (
      candidate.startsWith("rpc_background_jobs__") ||
      candidate.startsWith("background_jobs__")
    );
  });
}

function _decodeSafeEdgeSegment(
  options: Readonly<{
    segment: string;
    isUnsafe: (value: string) => boolean;
    depth?: number;
  }>,
): string | undefined {
  const { segment, isUnsafe, depth = 0 } = options;
  if (isUnsafe(segment)) {
    return undefined;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    return undefined;
  }
  if (isUnsafe(decoded)) {
    return undefined;
  }
  if (!PERCENT_OCTET_PATTERN.test(decoded)) {
    return decoded.toLowerCase();
  }
  if (depth + 1 >= MAX_SEGMENT_DECODE_PASSES) {
    return undefined;
  }
  return _decodeSafeEdgeSegment({
    segment: decoded,
    isUnsafe,
    depth: depth + 1,
  });
}

function _isBlockedEdgeUrl(resolved: Readonly<URL>): boolean {
  if (
    resolved.origin !== EDGE_BASE_ORIGIN ||
    resolved.search !== "" ||
    resolved.hash !== ""
  ) {
    return true;
  }
  const rawSegments = resolved.pathname.split("/").filter((segment) => {
    return segment.length > 0;
  });
  if (
    rawSegments.length < 3 ||
    rawSegments[0]?.toLowerCase() !== "functions" ||
    rawSegments[1]?.toLowerCase() !== "v1"
  ) {
    return true;
  }
  const functionName = _decodeSafeEdgeSegment({
    segment: rawSegments[2]!,
    isUnsafe: _isUnsafeFunctionSegment,
  });
  if (functionName === undefined || functionName === "jobs") {
    return true;
  }
  return !rawSegments.slice(3).every((segment) => {
    return (
      _decodeSafeEdgeSegment({ segment, isUnsafe: _isUnsafeParamSegment }) !==
      undefined
    );
  });
}

function _isBlockedGenericEdgeRoute(
  options: Readonly<{ route: string; interpolated: string }>,
): boolean {
  return [options.route, options.interpolated].some((candidate) => {
    if (
      candidate.includes("?") ||
      candidate.includes("#") ||
      _hasAsciiControlChar(candidate)
    ) {
      return true;
    }
    try {
      const direct = new URL(`${EDGE_BASE_URL}${candidate}`);
      const relative = new URL(candidate.replace(/^\/+/, ""), EDGE_BASE_URL);
      return _isBlockedEdgeUrl(direct) || _isBlockedEdgeUrl(relative);
    } catch {
      return true;
    }
  });
}

/**
 * Generic-IPC bypass guards used exclusively by `registerServerApiHandlers` to
 * keep `serverApi.rpc` and `serverApi.invokeFunction` from reaching background
 * job endpoints or escaping `/functions/v1/`.
 */
export const BackgroundJobBypassGuards = {
  /**
   * Returns whether `name` targets a background job RPC or path escape blocked
   * on generic IPC.
   */
  isBlockedGenericRpc: _isBlockedGenericRpc,

  /**
   * Returns whether a generic edge route targets `/functions/v1/jobs/*` or
   * attempts to escape `/functions/v1/`.
   */
  isBlockedGenericEdgeRoute: _isBlockedGenericEdgeRoute,
};
