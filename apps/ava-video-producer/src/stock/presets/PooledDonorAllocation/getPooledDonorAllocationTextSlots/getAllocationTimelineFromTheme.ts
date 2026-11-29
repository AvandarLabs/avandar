import { prop, propEq } from "@avandar/utils";
import { getAllocationIdentitiesFromInput } from "../getAllocationIdentitiesFromInput";
import {
  getAllocationProgress,
  getAllocationScaledStagger,
  getAllocationTokenPlacement,
  type AllocationFramePose,
  type AllocationScoopPose,
  type AllocationTokenPlacement,
  type AllocationTokenPose,
  type AllocationTrayPose,
} from "../PooledDonorAllocationTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../PooledDonorAllocation.schema";

type BatchBounds = {
  right: number;
  bottom: number;
  width: number;
  height: number;
};

type TokenFrameContext = {
  theme: ResolvedVideoTheme;
  identities: ReturnType<typeof getAllocationIdentitiesFromInput>;
  placements: readonly AllocationTokenPlacement[];
  trays: readonly AllocationTrayPose[];
  frame: number;
  poolStagger: number;
  batchStagger: number;
};

type ScoopTimings = {
  index: number;
  pickup: number;
  lift: number;
  release: number;
  retreat: number;
  appear: number;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _getTrayPose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  donorIndex: number,
): AllocationTrayPose {
  const revealAuthored =
    theme.semantic.motion.reveal.duration ?? theme.semantic.motion.panel;
  const angle =
    0.22 *
    getAllocationProgress(theme, "reveal", frame, 18, revealAuthored) *
    (1 -
      getAllocationProgress(
        theme,
        "exit",
        frame,
        62,
        theme.semantic.motion.whip,
      ));
  return {
    x: 64 + (donorIndex * 880) / input.contributions.length,
    y: 148,
    cosine: Math.cos(angle),
    sine: Math.sin(angle),
  };
}

function _getAllocatedY(
  allocation: number,
  pooledY: number,
  corridorY: number,
  targetY: number,
): number {
  if (allocation === 0) {
    return pooledY;
  }
  const descend = Math.min(1, allocation / 0.45);
  const insert = Math.max(0, (allocation - 0.85) / 0.15);
  return _mix(insert, _mix(descend, pooledY, corridorY), targetY);
}

function _getTokenOwner(allocation: number, pooling: number): string {
  if (allocation === 1) {
    return "request";
  }
  if (allocation > 0) {
    return "coordinator";
  }
  return pooling === 1 ? "pool" : "donor";
}

function _getSingleTokenPose(
  context: Readonly<TokenFrameContext>,
  index: number,
): AllocationTokenPose {
  const token = context.identities[index];
  const place = context.placements[index];
  const tray = context.trays[token.donorIndex];
  const pooling = getAllocationProgress(
    context.theme,
    "travel",
    context.frame,
    32 + token.donorIndex * context.poolStagger,
    20,
  );
  const sourceX = tray.x - 20 + (token.unitIndex * 32 + 20) * tray.cosine;
  const sourceY = tray.y + (token.unitIndex * 32 + 20) * tray.sine;
  const pooledX = _mix(Math.min(1, pooling * 2), sourceX, place.poolX);
  const pooledY = _mix(Math.max(0, pooling * 2 - 1), sourceY, place.poolY);
  const allocation =
    token.requestId === null
      ? 0
      : getAllocationProgress(
          context.theme,
          "travel",
          context.frame,
          64 + place.requestIndex * context.batchStagger,
          14,
        );
  const slide = Math.max(0, Math.min(1, (allocation - 0.45) / 0.4));
  return {
    donorIndex: token.donorIndex,
    unitIndex: token.unitIndex,
    requestId: token.requestId ?? undefined,
    earmarkedRequestId: token.donor.earmarkedRequestId ?? undefined,
    mark: token.donor.mark,
    x: _mix(slide, pooledX, place.targetX),
    y: _getAllocatedY(allocation, pooledY, place.corridorY, place.targetY),
    owner: _getTokenOwner(allocation, pooling),
    arrived: allocation === 1,
  };
}

function _getTokensForFrame(
  context: Readonly<Omit<TokenFrameContext, "trays" | "frame">>,
  trays: readonly AllocationTrayPose[],
  frame: number,
): AllocationTokenPose[] {
  const frameContext: TokenFrameContext = { ...context, trays, frame };
  return context.identities.map((_token, index) => {
    return _getSingleTokenPose(frameContext, index);
  });
}

function _getBatchBounds(
  tokens: readonly AllocationTokenPose[],
  requestId: string,
): BatchBounds {
  const batch = tokens.filter(propEq("requestId", requestId));
  const left = Math.min(...batch.map(prop("x"))) - 23;
  const right = Math.max(...batch.map(prop("x"))) + 23;
  const top = Math.min(...batch.map(prop("y"))) - 22;
  const bottom = Math.max(...batch.map(prop("y"))) + 24;
  return { right, bottom, width: right - left, height: bottom - top };
}

function _getPreviousBatch(
  input: Readonly<Input>,
  index: number,
  batch: Readonly<BatchBounds>,
  settledTokens: readonly AllocationTokenPose[],
): BatchBounds {
  if (index === 0) {
    return { ...batch, right: 893, bottom: 355 };
  }
  const previous = _getBatchBounds(settledTokens, input.requests[index - 1].id);
  return { ...previous, bottom: previous.bottom + 26 };
}

function _getScoopTimings(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
): ScoopTimings {
  const stagger = getAllocationScaledStagger(theme, 20);
  const index = Math.max(
    0,
    Math.min(input.requests.length - 1, Math.floor((frame - 62) / 20)),
  );
  const start = 62 + index * stagger;
  const press = theme.semantic.motion.press;
  return {
    index,
    pickup: getAllocationProgress(theme, "entrance", frame, start, 1),
    lift: getAllocationProgress(theme, "entrance", frame, start + 1, 1),
    release: getAllocationProgress(theme, "entrance", frame, start + 16, press),
    retreat: getAllocationProgress(
      theme,
      "entrance",
      frame,
      62 + input.requests.length * stagger,
      10,
    ),
    appear: getAllocationProgress(theme, "entrance", frame, 60, 2),
  };
}

function _getScoopPose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  tokens: readonly AllocationTokenPose[],
  settledTokens: readonly AllocationTokenPose[],
  frame: number,
): AllocationScoopPose {
  const timings = _getScoopTimings(input, theme, frame);
  const batch = _getBatchBounds(tokens, input.requests[timings.index].id);
  const previousBatch = _getPreviousBatch(
    input,
    timings.index,
    batch,
    settledTokens,
  );
  const rawHandX = _mix(timings.pickup, previousBatch.right, batch.right);
  const rawHandY = _mix(
    timings.lift,
    previousBatch.bottom,
    batch.bottom + timings.release * 26,
  );
  return {
    left: rawHandX - _mix(timings.pickup, previousBatch.width, batch.width),
    right: rawHandX,
    top: rawHandY - _mix(timings.pickup, previousBatch.height, batch.height),
    bottom: rawHandY,
    bodyX: _mix(timings.retreat, rawHandX + 32, 925),
    bodyY: _mix(timings.retreat, Math.max(352, rawHandY - 32), 345),
    handX: _mix(timings.retreat, rawHandX, 913),
    handY: _mix(timings.retreat, rawHandY, 355),
    opacity: (1 - timings.retreat) * timings.appear,
  };
}

/** Samples trays, tokens, scoop, and live counts across all 180 frames. */
export function getAllocationTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): AllocationFramePose[] {
  const identities = getAllocationIdentitiesFromInput(input);
  const placements = identities.map((_token, index) => {
    return getAllocationTokenPlacement(input, identities, index);
  });
  const tokenContext = {
    theme,
    identities,
    placements,
    poolStagger: getAllocationScaledStagger(theme, 3),
    batchStagger: getAllocationScaledStagger(theme, 20),
  };
  const settledTrays = input.contributions.map((_donor, donorIndex) => {
    return _getTrayPose(input, theme, 150, donorIndex);
  });
  const settledTokens = _getTokensForFrame(tokenContext, settledTrays, 150);
  return LOOP_FRAMES.map((frame) => {
    const trays = input.contributions.map((_donor, donorIndex) => {
      return _getTrayPose(input, theme, frame, donorIndex);
    });
    const tokens = _getTokensForFrame(tokenContext, trays, frame);
    return {
      frame,
      trays,
      tokens,
      scoop: _getScoopPose(input, theme, tokens, settledTokens, frame),
      envelopeClose: getAllocationProgress(theme, "exit", frame, 118, 14),
      poolRemaining: tokens.filter((token) => {
        return token.owner === "pool";
      }).length,
      arrivedCounts: input.requests.map((request) => {
        return tokens.filter((token) => {
          return token.arrived && token.requestId === request.id;
        }).length;
      }),
    };
  });
}
