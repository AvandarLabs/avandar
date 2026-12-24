import { Motion } from "../../../../motion";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getClearColor,
  LEAST_CONTRAST,
} from "../../AidCargoModeHandoff/cargoLook/getClearColor";
import { getOpaqueColor } from "../../AidCargoModeHandoff/cargoLook/getOpaqueColor";
import { getMarketTravel, type getMarketPayment } from "../getMarketSchedule";
import { MarketCheckoutUnitLabel } from "../MarketCheckoutUnitLabel/MarketCheckoutUnitLabel";
import { MARKET_LABEL_SIZE } from "../marketLabels.constants";
import { TenderLabels } from "./TenderLabels";
import { TenderTotal } from "./TenderTotal";
import type { Input } from "../HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  total: number;
  payment: ReturnType<typeof getMarketPayment>;
};

function useTenderLook(accent: string): { face: string; ink: string } {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { mantine } = GraphicThemeHooks.useGraphicTheme();
  const face = getOpaqueColor({
    color: tokens.color.surface,
    behind: tokens.color.ground,
  });
  const ink = getClearColor({
    candidates: [accent, tokens.color.text, mantine.black, mantine.white],
    grounds: [face],
    least: LEAST_CONTRAST.text,
  });
  return { face, ink };
}

/** A banknote for cash, a ticket with notched sides otherwise. */
function _buildTenderPath(tender: Input["tender"]): string {
  return tender === "cash"
    ? "M-44 -17 H44 V17 H-44 Z M-38 -12 H38 V12 H-38 Z"
    : "M-44 -17 H44 V-6 Q29 0 44 6 V17 H-44 V6 Q-29 0 -44 -6 Z";
}

function useTenderPosition({
  frame,
  payment,
}: Readonly<Pick<Props, "frame" | "payment">>): { x: number; y: number } {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const progress = getMarketTravel({
    frame,
    from: payment.departure,
    to: payment.dock,
    easing: motion.travel.easing,
  });
  const x = Motion.mix({ t: progress, from: 224, to: 771 });
  const y = 541;
  return { x, y };
}

/** Carries the labeled tender along the lane below the basket. */
export function MarketTender({
  input,
  frame,
  accent,
  total,
  payment,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { x, y } = useTenderPosition({ frame, payment });
  const { face, ink } = useTenderLook(accent);
  return (
    <g>
      <g
        data-tender={input.tender}
        data-x={x}
        data-owner={
          frame >= payment.dock
            ? "retailer"
            : frame < payment.departure
              ? "shopper"
              : "transfer"
        }
        transform={`translate(${x} ${y})`}
      >
        <SteadyShape
          shape={{ kind: "path", d: _buildTenderPath(input.tender) }}
          profile={tokens.sketch.shape}
          fill={face}
          stroke={ink}
          strokeWidth={Math.min(3, scales.stroke(tokens.stroke.default))}
        />
        <TenderTotal total={total} ink={ink} canvasOffset={{ x, y }} />
      </g>
      <TenderLabels {...{ input, x }} />
    </g>
  );
}
