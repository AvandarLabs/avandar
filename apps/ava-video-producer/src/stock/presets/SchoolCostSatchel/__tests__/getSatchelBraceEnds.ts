import assert from "node:assert/strict";

type BracePaint = {
  command: string;
  x: number;
  y: number;
  pendingX: number | undefined;
  xs: number[];
  ys: number[];
};

function _applyAxisToken({
  state,
  value,
}: Readonly<{ state: BracePaint; value: number }>): BracePaint | undefined {
  if (state.command === "H" || state.command === "h") {
    const x = state.command === "h" ? state.x + value : value;
    return { ...state, x, xs: [...state.xs, x] };
  }
  if (state.command === "V" || state.command === "v") {
    const y = state.command === "v" ? state.y + value : value;
    return { ...state, y, ys: [...state.ys, y] };
  }
  return undefined;
}

function _applyPointToken({
  state,
  value,
}: Readonly<{ state: BracePaint; value: number }>): BracePaint {
  if (state.pendingX === undefined) {
    return { ...state, pendingX: value };
  }
  const relative = state.command === "m" || state.command === "l";
  const x = relative ? state.x + state.pendingX : state.pendingX;
  const y = relative ? state.y + value : value;
  return {
    command: state.command,
    x,
    y,
    pendingX: undefined,
    xs: [...state.xs, x],
    ys: [...state.ys, y],
  };
}

function _applyBraceToken({
  state,
  token,
}: Readonly<{ state: BracePaint; token: string }>): BracePaint {
  if (/^[MmLlHhVv]$/.test(token)) {
    return { ...state, command: token, pendingX: undefined };
  }
  const value = Number(token);
  return (
    _applyAxisToken({ state, value }) ?? _applyPointToken({ state, value })
  );
}

/**
 * Reads the painted sum-brace path from satchel markup so layout tests can
 * compare the brace ends and tick with the total line.
 */
export function getSatchelBraceEnds(markup: string): {
  left: number;
  right: number;
  bottom: number;
} {
  const group = markup.match(
    /data-total-bracket="true"[\s\S]*?<path[^>]*\sd="([^"]+)"/,
  );
  assert.ok(group, "The sum brace must be painted");
  const tokens = group[1].match(/[MmLlHhVv]|-?\d*\.?\d+/g) ?? [];
  const painted = tokens.reduce(
    (state, token) => {
      return _applyBraceToken({ state, token });
    },
    {
      command: "M",
      x: 0,
      y: 0,
      pendingX: undefined as number | undefined,
      xs: [] as number[],
      ys: [] as number[],
    },
  );
  return {
    left: Math.min(...painted.xs),
    right: Math.max(...painted.xs),
    bottom: Math.max(...painted.ys),
  };
}
