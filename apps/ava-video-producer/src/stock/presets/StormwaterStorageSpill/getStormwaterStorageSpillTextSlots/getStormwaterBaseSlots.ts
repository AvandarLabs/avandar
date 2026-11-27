import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  STORMWATER_STORAGE_SPILL_ITEM,
  getStormwaterDestinationOrder,
  type StormwaterVolumes,
} from "../StormwaterStorageSpillTextGeometry";
import {
  WATER_DESTINATIONS,
  type WaterDestination,
} from "../waterDestinationKeys";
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

type HeaderSlotTuple = readonly [
  ReadonlyArray<string | number>,
  string,
  number,
  number,
  number,
  number,
];

function _getHeaderAndCapacityEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StormwaterBaseSlotEntry[] {
  const rows: readonly HeaderSlotTuple[] = [
    [
      ["boundary", "locationLabel"],
      input.boundary.locationLabel,
      55,
      34,
      420,
      3,
    ],
    [["boundary", "periodLabel"], input.boundary.periodLabel, 500, 34, 405, 3],
    [["decision", "actorLabel"], input.decision.actorLabel, 55, 78, 400, 3],
    [["decision", "actionLabel"], input.decision.actionLabel, 500, 78, 405, 3],
    [["copy", "inflow"], input.copy.inflow, 500, 145, 215, 3],
    [["copy", "capacity"], input.copy.capacity, 55, 130, 190, 4],
    [
      ["detentionCapacityM3"],
      `${input.detentionCapacityM3} ${input.copy.unit}`,
      55,
      205,
      190,
      2,
    ],
  ];
  return rows.map(([fieldPath, text, x, y, width, maxLines]) => {
    return {
      slot: getStockLabelSlot(
        theme,
        STORMWATER_STORAGE_SPILL_ITEM,
        fieldPath,
        text,
        x,
        y,
        width,
        12,
        maxLines,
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

function _createCaptionKeyEntry(
  theme: ResolvedVideoTheme,
  destination: WaterDestination,
  badgeX: number,
): StormwaterBaseSlotEntry {
  return {
    slot: {
      ...getStockLabelSlot(
        theme,
        STORMWATER_STORAGE_SPILL_ITEM,
        ["copy", destination],
        String(WATER_DESTINATIONS[destination].number),
        badgeX - 4,
        440,
        10,
        12,
        1,
      ),
      slotId: `keys.caption.${destination}`,
    },
    badge: { cx: badgeX, cy: 436, radius: 8 },
  };
}

function _createDestinationColumnEntries(
  options: Readonly<BaseSlotsOptions>,
  destination: WaterDestination,
  index: number,
): StormwaterBaseSlotEntry[] {
  const { input, theme, volumes } = options;
  const columnX = 55 + index * 220;
  return [
    _createCaptionKeyEntry(theme, destination, 40 + index * 220),
    {
      slot: getStockLabelSlot(
        theme,
        STORMWATER_STORAGE_SPILL_ITEM,
        ["copy", destination],
        input.copy[destination],
        columnX,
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
          columnX,
          492,
          190,
          12,
          3,
        ),
        slotId: `destinations.${destination}.amount`,
      },
    },
  ];
}

function _getDestinationEntries(
  options: Readonly<BaseSlotsOptions>,
): StormwaterBaseSlotEntry[] {
  return getStormwaterDestinationOrder(options.input.overflowSide).flatMap(
    (destination, index) => {
      return _createDestinationColumnEntries(options, destination, index);
    },
  );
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
