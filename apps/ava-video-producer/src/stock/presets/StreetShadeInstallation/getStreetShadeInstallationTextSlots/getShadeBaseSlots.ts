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

type HeaderSlotSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
};

function _getHeaderEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ShadeBaseSlotEntry[] {
  const specs: HeaderSlotSpec[] = [
    {
      fieldPath: ["copy", "map"],
      text: input.copy.map,
      x: 45,
      y: 28,
      width: 410,
    },
    {
      fieldPath: ["referenceCondition"],
      text: input.referenceCondition,
      x: 500,
      y: 28,
      width: 410,
    },
    {
      fieldPath: ["decision", "actorLabel"],
      text: input.decision.actorLabel,
      x: 45,
      y: 69,
      width: 410,
    },
    {
      fieldPath: ["decision", "actionLabel"],
      text: input.decision.actionLabel,
      x: 500,
      y: 69,
      width: 410,
    },
    {
      fieldPath: ["copy", "existing"],
      text: input.copy.existing,
      x: 45,
      y: 116,
      width: 220,
    },
    {
      fieldPath: ["copy", "added"],
      text: input.copy.added,
      x: 300,
      y: 116,
      width: 250,
    },
    {
      fieldPath: ["copy", input.decision.stage],
      text: input.copy[input.decision.stage],
      x: 650,
      y: 116,
      width: 260,
    },
  ];
  return specs.map((spec) => {
    return {
      slot: getStockLabelSlot(
        theme,
        STREET_SHADE_INSTALLATION_ITEM,
        spec.fieldPath,
        spec.text,
        spec.x,
        spec.y,
        spec.width,
        12,
        3,
      ),
    };
  });
}

function _getZoneAndLegendEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ShadeBaseSlotEntry[] {
  const zoneEntries: ShadeBaseSlotEntry[] = input.zones.map((zone, index) => {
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
  const legendEntries: ShadeBaseSlotEntry[] = input.installations.flatMap(
    (item, index) => {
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
    },
  );
  return [...zoneEntries, ...legendEntries];
}

function _getSummaryEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ShadeBaseSlotEntry[] {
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
  const balanceEntries: ShadeBaseSlotEntry[] = input.showAreaBalance
    ? [
        {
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
        },
      ]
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
    ..._getZoneAndLegendEntries(input, theme),
    ..._getSummaryEntries(input, theme),
  ];
}
