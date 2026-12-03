import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { ENDPOINT_NUMBER_SIZE } from "../../graphics-data/EventBus/EventBus.constants";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Endpoint cards and ordinals retain local baselines while arriving. */
export function getEventBusEndpointLayout({
  name,
  index,
  kind,
  theme,
}: GetEventBusEndpointLayoutOptions): Readonly<{
  x: number;
  center: number;
  slot: SingleLineTextSlot;
  ordinal: SingleLineTextSlot;
}> {
  const { x, center } = getEventBusEndpointPosition(index);
  const isProducer = kind === "producers";
  const inset =
    (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2;
  const availableWidth = Math.min(100, 120 - inset * 2);
  const slot: SingleLineTextSlot = {
    item: "event-bus",
    slotId: `${kind}.${index}`,
    fieldPath: [kind, index],
    tokenPath: "text.graphic.itemLabel",
    text: name,
    ..._getStyle(theme, "itemLabel"),
    policy: "single-line",
    x: center,
    y: isProducer ? 163 : 460,
    anchor: "middle",
    width: 100,
    availableBounds: _getBounds(center, isProducer, inset, availableWidth),
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-pill"
      : undefined,
    classicReference: { fontId: "arial", fontSize: 21 },
  };
  return {
    x,
    center,
    slot,
    ordinal: getEventBusOrdinalSlot({ index, kind, theme }),
  };
}
/** Ordinals stay independent of arriving card transforms. */
export function getEventBusOrdinalSlot({
  index,
  kind,
  theme,
}: GetEventBusOrdinalSlotOptions): SingleLineTextSlot {
  const { center } = getEventBusEndpointPosition(index);
  const field = kind === "producers" ? "producerNumber" : "subscriberNumber";
  return {
    item: "event-bus",
    slotId: `${kind}.${index}.ordinal`,
    fieldPath: [kind, index],
    tokenPath: "text.graphic.detail",
    text: getStockDisplayCopyFromDescriptor({
      descriptor: LEGACY_DISPLAY_COPY["event-bus"][field],
      values: { number: `0${index + 1}` },
    }),
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic.detail,
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
      size: ENDPOINT_NUMBER_SIZE,
    }),
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    x: center,
    y: kind === "producers" ? 101 : 520,
    anchor: "middle",
    width: 260,
    availableBounds: {
      x: center - 130,
      y: kind === "producers" ? 0 : 490,
      width: 260,
      height: kind === "producers" ? 121 : 110,
    },
  };
}

/** Authored horizontal endpoint spacing shared by both endpoint families. */
export function getEventBusEndpointPosition(index: number): Readonly<{
  x: number;
  center: number;
}> {
  const x = 160 + index * 260;
  return { x, center: x + 60 };
}

type GetEventBusEndpointLayoutOptions = Readonly<{
  name: string;
  index: number;
  kind: "producers" | "subscribers";
  theme: ResolvedVideoTheme;
}>;

type GetEventBusOrdinalSlotOptions = Readonly<{
  index: number;
  kind: "producers" | "subscribers";
  theme: ResolvedVideoTheme;
}>;

function _getStyle(theme: ResolvedVideoTheme, role: "itemLabel") {
  return getEffectiveStockTextStyle({
    role: theme.semantic.text.graphic[role],
    codeRole: theme.semantic.text.graphic.code,
    fontSizes: theme.mantine.fontSizes,
  });
}

function _getBounds(
  center: number,
  isProducer: boolean,
  inset: number,
  width: number,
) {
  return {
    x: center - width / 2,
    y: (isProducer ? 121 : 418) + inset,
    width,
    height: 72 - inset * 2,
  };
}
