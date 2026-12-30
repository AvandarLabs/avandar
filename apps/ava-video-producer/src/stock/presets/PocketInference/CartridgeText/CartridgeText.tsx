import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  usePocketDeviceContainer,
  usePocketSocketContainer,
} from "../pocketEnclosureHelpers";
import { PocketFitText } from "../PocketFitText";
import { CartridgePlaceholder } from "./CartridgePlaceholder";
import type { Input } from "../PocketInference.schema";
import type { ReactNode } from "react";

type Props = { input: Input; y: number };
function useCartridgeEnclosures({
  input,
  y,
}: Readonly<{ input: Input; y: number }>) {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const device = usePocketDeviceContainer(input.deviceShape);
  const socket = usePocketSocketContainer(input.showCutaway);
  const cartridge = {
    left: 202,
    top: y,
    width: 556,
    height: 72,
    radius: scales.corner(6),
    stroke: 0.5,
  };
  // The arriving card is enclosed by the socket once it is seated inside it.
  const isSeated =
    y >= socket.top && y + cartridge.height <= socket.top + socket.height;
  return isSeated ? [cartridge, device, socket] : [cartridge, device];
}

function _createCartridgeLabels({
  input,
  y,
  color,
}: Readonly<{
  input: Input;
  y: number;
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"];
}>) {
  return [
    {
      field: "label",
      text: input.model.label,
      x: 220,
      y: y + 24,
      width: 300,
      fontSize: 14 as const,
      maxLines: 2,
      color: color.text,
    },
    {
      field: "detail",
      text: input.model.detail,
      x: 544,
      y: y + 18,
      width: 198,
      fontSize: 12 as const,
      maxLines: 3,
      color: color.textMuted,
    },
  ];
}

/** The part of the cartridge above the pulse that scans it. */
const WORDS_HEIGHT = 51;

/** Model identity and optional detail sit on the resident cartridge face. */
export function CartridgeText({ input, y }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const containers = useCartridgeEnclosures({ input, y });
  if (!input.showLabels) {
    return <CartridgePlaceholder y={y} />;
  }
  const labels = _createCartridgeLabels({ input, y, color: tokens.color });
  return (
    <g>
      {labels.map(({ field, ...label }) => {
        return (
          <PocketFitText
            key={label.x}
            {...label}
            fieldPath={["model", field]}
            containers={containers}
            bottom={y + WORDS_HEIGHT}
          />
        );
      })}
    </g>
  );
}
