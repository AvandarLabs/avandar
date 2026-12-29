import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { OutletOperator } from "./OutletOperator/OutletOperator";
import { BasinTerrain } from "./StormwaterBasin/BasinTerrain";
import { CapacityRule } from "./StormwaterBasin/CapacityRule";
import { HeldWater } from "./StormwaterBasin/HeldWater";
import { StormwaterHeader } from "./StormwaterHeader";
import {
  useStormwaterType,
  type StormwaterType,
} from "./StormwaterLabel/useStormwaterType";
import { useStormwaterState, type StormwaterState } from "./useStormwaterState";
import {
  getWaterBalance,
  type WaterBalance,
} from "./WaterBalance/getWaterBalance";
import {
  useWaterColors,
  type WaterColors,
} from "./WaterBalance/useWaterColors";
import { DestinationRail } from "./WaterDestinations/DestinationRail";
import { SceneKeys } from "./WaterDestinations/SceneKeys";
import { WaterEquation } from "./WaterEquation/WaterEquation";
import { StormInflow } from "./WaterRoutes/StormInflow";
import { WaterOutlet } from "./WaterRoutes/WaterOutlet";
import { WaterSpill } from "./WaterRoutes/WaterSpill";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./StormwaterStorageSpill.schema";
import type { ReactNode } from "react";

/** Explicit content joins the shared stock frame contract. */
export type Props = GraphicProps & { input: Input };

/** What all parts of the scene read, so that they agree on every frame. */
type StormwaterScene = {
  balance: WaterBalance;
  state: StormwaterState;
  type: StormwaterType;
  colors: WaterColors;
  quietColor: string;
};

function useStormwaterScene({
  input,
  frame,
}: Readonly<Pick<Props, "input" | "frame">>): StormwaterScene {
  const balance = getWaterBalance(input);
  const colors = useWaterColors(balance);
  return {
    balance,
    colors,
    state: useStormwaterState({ frame, balance }),
    type: useStormwaterType({ input, balance }),
    quietColor: useQuietLineColor({ accent: colors.detained, on: "ground" }),
  };
}

/**
 * The water of one storm goes to four places: into the ground, through a
 * controlled outlet, into the basin, and over its crest. Water only crosses
 * the crest once the basin is full and some is still left.
 */
export function StormwaterStorageSpill({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const scene = useStormwaterScene({ input, frame });
  const { balance, state, type, colors, quietColor } = scene;
  const { crestY, shares } = balance;
  const side = input.overflowSide;
  return (
    <g>
      <StormwaterHeader {...{ input, type }} />
      <BasinTerrain {...{ side, crestY }} />
      <HeldWater surfaceY={state.surfaceY} color={colors.detained} />
      <CapacityRule {...{ input, crestY, type, quietColor }} />
      {(["infiltration", "discharge"] as const).map((destination) => {
        return (
          <WaterOutlet
            key={destination}
            {...{ destination, state, quietColor }}
            share={shares[destination]}
            color={colors[destination]}
          />
        );
      })}
      <StormInflow {...{ input, type, state, accent }} />
      <WaterSpill
        {...{ side, crestY, state, color: colors.overflow }}
        share={shares.overflow}
      />
      <SceneKeys {...{ side, colors, quietColor }} />
      <OutletOperator
        {...{ input, type, accent, quietColor }}
        turning={state.turning}
      />
      <DestinationRail
        {...{ frame, input, balance, type, colors, quietColor }}
      />
      <WaterEquation
        {...{ frame, input, balance, colors, quietColor }}
        amountSize={type.amount}
      />
    </g>
  );
}
