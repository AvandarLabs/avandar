import { propEq } from "@avandar/utils";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { STREET_SHADE_INSTALLATION_ITEM } from "../StreetShadeInstallationTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../StreetShadeInstallation.schema";

/** Unfinalized street shade slot with optional balance-phase metadata. */
export type ShadeBaseSlotEntry = {
  slot: WrappedTextSlot;
  isBalance?: boolean;
};

type HeaderSlotTuple = readonly [
  ReadonlyArray<string | number>,
  string,
  number,
  number,
  number,
];

function _getHeaderEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ShadeBaseSlotEntry[] {
  const rows: readonly HeaderSlotTuple[] = [
    [["copy", "map"], input.copy.map, 45, 28, 410],
    [["referenceCondition"], input.referenceCondition, 500, 28, 410],
    [["decision", "actorLabel"], input.decision.actorLabel, 45, 69, 410],
    [["decision", "actionLabel"], input.decision.actionLabel, 500, 69, 410],
    [["copy", "existing"], input.copy.existing, 45, 116, 220],
    [["copy", "added"], input.copy.added, 300, 116, 250],
    [
      ["copy", input.decision.stage],
      input.copy[input.decision.stage],
      650,
      116,
      260,
    ],
  ];
  return rows.map(([fieldPath, text, x, y, width]) => {
    return {
      slot: getStockLabelSlot(
        theme,
        STREET_SHADE_INSTALLATION_ITEM,
        fieldPath,
        text,
        x,
        y,
        width,
        12,
        3,
      ),
    };
  });
}

function _getZoneEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ShadeBaseSlotEntry[] {
  return input.zones.map((zone, index) => {
    return {
      slot: getStockLabelSlot(
        theme,
        STREET_SHADE_INSTALLATION_ITEM,
        ["zones", index, "label"],
        zone.label,
        45,
        178 + index * 65,
        195,
        12,
        3,
      ),
    };
  });
}

function _getLegendEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ShadeBaseSlotEntry[] {
  return input.installations.flatMap((item, index) => {
    const zoneIndex = input.zones.findIndex(propEq("id", item.zoneId));
    const zone = input.zones[zoneIndex];
    const x = 45 + index * 225;
    return [
      {
        slot: getStockLabelSlot(
          theme,
          STREET_SHADE_INSTALLATION_ITEM,
          ["installations", index, "label"],
          item.label,
          x,
          450,
          195,
          12,
          3,
        ),
      },
      {
        slot: {
          ...getStockLabelSlot(
            theme,
            STREET_SHADE_INSTALLATION_ITEM,
            ["zones", zoneIndex, "label"],
            zone.label,
            x,
            496,
            195,
            12,
            3,
          ),
          slotId: `installations.${index}.zoneLabel`,
        },
      },
    ];
  });
}

function _createAreaBalanceSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ShadeBaseSlotEntry {
  const total = input.zones.reduce((sum, zone) => {
    return sum + zone.areaM2;
  }, 0);
  const shaded =
    input.zones.reduce((sum, zone) => {
      return sum + zone.existingShadeM2;
    }, 0) +
    input.installations.reduce((sum, item) => {
      return sum + item.addedShadeM2;
    }, 0);
  return {
    slot: {
      ...getStockLabelSlot(
        theme,
        STREET_SHADE_INSTALLATION_ITEM,
        ["zones"],
        `${input.copy.shaded}: ${shaded} + ${input.copy.unshaded}: ${total - shaded} = ${total} ${input.copy.unit}`,
        45,
        552,
        865,
        12,
        2,
      ),
      slotId: "areaBalance",
    },
    isBalance: true,
  };
}

function _getSummaryEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ShadeBaseSlotEntry[] {
  const balanceEntries = input.showAreaBalance
    ? [_createAreaBalanceSlot(input, theme)]
    : [];
  const disclaimerEntry: ShadeBaseSlotEntry = {
    slot: getStockLabelSlot(
      theme,
      STREET_SHADE_INSTALLATION_ITEM,
      ["copy", "disclaimer"],
      input.copy.disclaimer,
      45,
      590,
      865,
      12,
      1,
    ),
  };
  return [...balanceEntries, disclaimerEntry];
}

/**
 * Declares all unfinalized header, zone, installation legend, conditional
 * balance, and disclaimer slot entries for `street-shade-installation`.
 */
export function getShadeBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ShadeBaseSlotEntry[] {
  return [
    ..._getHeaderEntries(input, theme),
    ..._getZoneEntries(input, theme),
    ..._getLegendEntries(input, theme),
    ..._getSummaryEntries(input, theme),
  ];
}
