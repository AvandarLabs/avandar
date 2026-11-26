import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  STORMWATER_STORAGE_SPILL_ITEM,
  getStormwaterDestinationOrder,
  type StormwaterVolumes,
} from "../StormwaterStorageSpillTextGeometry";
import { WATER_DESTINATIONS } from "../waterDestinationKeys";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../StormwaterStorageSpill.schema";

/** Circular badge bounds enclosing a numbered destination key slot. */
export type StormwaterKeyBadge = {
  cx: number;
  cy: number;
  radius: number;
};

/** Base slot plus optional circular badge and balance-phase metadata. */
export type StormwaterBaseSlotEntry = {
  slot: WrappedTextSlot;
  badge?: StormwaterKeyBadge;
  isBalance?: boolean;
};

type BaseSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  volumes: Readonly<StormwaterVolumes>;
};

type HeaderSlotSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  maxLines: number;
};

function _getHeaderAndCapacityEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StormwaterBaseSlotEntry[] {
  const specs: HeaderSlotSpec[] = [
    {
      fieldPath: ["boundary", "locationLabel"],
      text: input.boundary.locationLabel,
      x: 55,
      y: 34,
      width: 420,
      maxLines: 3,
    },
    {
      fieldPath: ["boundary", "periodLabel"],
      text: input.boundary.periodLabel,
      x: 500,
      y: 34,
      width: 405,
      maxLines: 3,
    },
    {
      fieldPath: ["decision", "actorLabel"],
      text: input.decision.actorLabel,
      x: 55,
      y: 78,
      width: 400,
      maxLines: 3,
    },
    {
      fieldPath: ["decision", "actionLabel"],
      text: input.decision.actionLabel,
      x: 500,
      y: 78,
      width: 405,
      maxLines: 3,
    },
    {
      fieldPath: ["copy", "inflow"],
      text: input.copy.inflow,
      x: 500,
      y: 145,
      width: 215,
      maxLines: 3,
    },
    {
      fieldPath: ["copy", "capacity"],
      text: input.copy.capacity,
      x: 55,
      y: 130,
      width: 190,
      maxLines: 4,
    },
    {
      fieldPath: ["detentionCapacityM3"],
      text: `${input.detentionCapacityM3} ${input.copy.unit}`,
      x: 55,
      y: 205,
      width: 190,
      maxLines: 2,
    },
  ];
  return specs.map((spec) => {
    return {
      slot: getStockLabelSlot(
        theme,
        STORMWATER_STORAGE_SPILL_ITEM,
        spec.fieldPath,
        spec.text,
        spec.x,
        spec.y,
        spec.width,
        12,
        spec.maxLines,
      ),
    };
  });
}

function _getPhysicalKeyEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StormwaterBaseSlotEntry[] {
  const entries = [
    { destination: "infiltration" as const, cx: 112, cy: 390 },
    { destination: "discharge" as const, cx: 632, cy: 390 },
    { destination: "detained" as const, cx: 600, cy: 392 },
    {
      destination: "overflow" as const,
      cx: input.overflowSide === "left" ? 37 : 837,
      cy: 390,
    },
  ];
  return entries.map(({ destination, cx, cy }) => {
    return {
      slot: {
        ...getStockLabelSlot(
          theme,
          STORMWATER_STORAGE_SPILL_ITEM,
          ["copy", destination],
          String(WATER_DESTINATIONS[destination].number),
          cx - 4,
          cy + 4,
          10,
          12,
          1,
        ),
        slotId: `keys.physical.${destination}`,
      },
      badge: { cx, cy, radius: 8 },
    };
  });
}

function _getDestinationEntries(
  options: Readonly<BaseSlotsOptions>,
): StormwaterBaseSlotEntry[] {
  const { input, theme, volumes } = options;
  const order = getStormwaterDestinationOrder(input.overflowSide);
  return order.flatMap((destination, index) => {
    const cx = 40 + index * 220;
    return [
      {
        slot: {
          ...getStockLabelSlot(
            theme,
            STORMWATER_STORAGE_SPILL_ITEM,
            ["copy", destination],
            String(WATER_DESTINATIONS[destination].number),
            cx - 4,
            440,
            10,
            12,
            1,
          ),
          slotId: `keys.caption.${destination}`,
        },
        badge: { cx, cy: 436, radius: 8 },
      },
      {
        slot: getStockLabelSlot(
          theme,
          STORMWATER_STORAGE_SPILL_ITEM,
          ["copy", destination],
          input.copy[destination],
          55 + index * 220,
          440,
          210,
          12,
          3,
        ),
      },
      {
        slot: {
          ...getStockLabelSlot(
            theme,
            STORMWATER_STORAGE_SPILL_ITEM,
            ["event", "incomingM3"],
            `${volumes[destination]} ${input.copy.unit}`,
            55 + index * 220,
            492,
            190,
            12,
            3,
          ),
          slotId: `destinations.${destination}.amount`,
        },
      },
    ];
  });
}

function _getFooterEntries(
  options: Readonly<BaseSlotsOptions>,
): StormwaterBaseSlotEntry[] {
  const { input, theme, volumes } = options;
  const balanceEntries: StormwaterBaseSlotEntry[] = input.showBalance
    ? [
        {
          slot: {
            ...getStockLabelSlot(
              theme,
              STORMWATER_STORAGE_SPILL_ITEM,
              ["event", "incomingM3"],
              `${volumes.incoming} = ${volumes.infiltration} + ${volumes.discharge} + ${volumes.detained} + ${volumes.overflow} ${input.copy.unit}`,
              55,
              551,
              850,
              12,
              2,
            ),
            slotId: "balance",
          },
          isBalance: true,
        },
      ]
    : [];
  const disclaimerEntry: StormwaterBaseSlotEntry = {
    slot: getStockLabelSlot(
      theme,
      STORMWATER_STORAGE_SPILL_ITEM,
      ["copy", "disclaimer"],
      input.copy.disclaimer,
      55,
      590,
      850,
      12,
      1,
    ),
  };
  return [...balanceEntries, disclaimerEntry];
}

/**
 * Declares all unfinalized header, capacity, key, destination, conditional
 * balance, and disclaimer slot entries for `stormwater-storage-spill`.
 */
export function getStormwaterBaseSlots(
  options: Readonly<BaseSlotsOptions>,
): StormwaterBaseSlotEntry[] {
  const { input, theme } = options;
  return [
    ..._getHeaderAndCapacityEntries(input, theme),
    ..._getPhysicalKeyEntries(input, theme),
    ..._getDestinationEntries(options),
    ..._getFooterEntries(options),
  ];
}
