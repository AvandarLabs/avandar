import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getClearColor,
  LEAST_CONTRAST,
} from "../AidCargoModeHandoff/cargoLook/getClearColor";
import { getOpaqueColor } from "../AidCargoModeHandoff/cargoLook/getOpaqueColor";
import {
  getMarketPayment,
  getMarketPicks,
  MARKET_OPEN,
} from "./getMarketSchedule";
import { MarketCheckout } from "./MarketCheckout";
import { MarketLabels } from "./MarketLabels";
import { MarketProduct } from "./MarketProduct";
import { MarketScenery } from "./MarketScenery";
import { MarketShopper } from "./MarketShopper";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

function useStageAccent(requestedAccent: string): string {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { mantine } = GraphicThemeHooks.useGraphicTheme();
  return getClearColor({
    candidates: [
      requestedAccent,
      tokens.color.text,
      mantine.black,
      mantine.white,
    ],
    grounds: [
      tokens.color.ground,
      getOpaqueColor({
        color: tokens.color.surface,
        behind: tokens.color.ground,
      }),
    ],
    least: LEAST_CONTRAST.shape,
  });
}

/** Complete authored purchase and shared frame parameters. */
export type Props = GraphicProps & { input: Input };
/** Household selection moves chosen products, then pays their exact total. */
export function HouseholdMarketChoice({
  input,
  frame,
  accent: requestedAccent,
}: Readonly<Props>): ReactNode {
  const accent = useStageAccent(requestedAccent);
  const motion = GraphicThemeHooks.useGraphicMotion();
  const picks = getMarketPicks(input);
  const payment = getMarketPayment(picks);
  const opening = getSteadyProgress({
    frame,
    from: MARKET_OPEN,
    to: Math.min(28, MARKET_OPEN + motion.reveal.duration),
    easing: motion.reveal.easing,
  });
  return (
    <g opacity={opening}>
      <MarketLabels input={input} />
      <MarketScenery {...{ accent, frame, payment }} />
      {input.products.map((product, index) => {
        return (
          <MarketProduct
            key={product.id}
            frame={frame}
            product={product}
            pick={picks.find((pick) => {
              return pick.index === index;
            })}
            index={index}
            accent={accent}
          />
        );
      })}
      <MarketShopper {...{ picks, payment, frame, accent }} />
      <MarketCheckout {...{ input, picks, payment, frame, accent }} />
    </g>
  );
}
