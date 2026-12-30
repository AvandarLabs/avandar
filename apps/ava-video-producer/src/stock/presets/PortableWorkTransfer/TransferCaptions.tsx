import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getTransferCaptions } from "./getTransferCaptions";
import { TransferText } from "./TransferText";
import { useTransferTextRole } from "./useTransferTextRole";
import type { TransferScene } from "./getTransferSceneFromFrame";
import type { Input } from "./PortableWorkTransfer.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; scene: TransferScene };

/** Names the tools, the owner, the originals and the copies of one frame. */
export function TransferCaptions(props: Readonly<Props>): ReactNode {
  const role = useTransferTextRole();
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const captions = getTransferCaptions({
    ...props,
    role,
    outlines: {
      card: scales.stroke(stroke.default) / 2,
      handle: scales.stroke(stroke.emphasis) / 2,
    },
  });
  return (
    <g>
      {captions.map(({ field, text, box, bottom }, index) => {
        return (
          // The captions are a fixed list, and only their wording changes.
          // react-doctor-disable-next-line no-array-index-as-key
          <TransferText
            key={index}
            text={text}
            box={box}
            bottom={bottom}
            fit={{ slotId: field.join("."), fieldPath: field }}
          />
        );
      })}
    </g>
  );
}
