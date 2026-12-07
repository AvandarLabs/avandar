import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { INSTALLATION_CATEGORIES } from "./installationColors";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./StreetShadeInstallation.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/** Every installation names its owning zone, including zero-area objects. */
export function ShadeLegend({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const palette = INSTALLATION_CATEGORIES.map((key) => {
    return tokens.color.categorical[key];
  });
  return (
    <g>
      {input.installations.map((item, index) => {
        const zoneIndex = input.zones.findIndex(propEq("id", item.zoneId));
        return (
          <g key={item.id} data-label-owner={item.id}>
            <rect
              data-installation-key={index}
              x={45 + index * 225}
              y={420}
              width={14}
              height={14}
              fill={palette[index]}
            />
            <SceneLabel
              text={item.label}
              fit={{
                slotId: `installations.${index}.label`,
                fieldPath: ["installations", index, "label"],
              }}
              x={45 + index * 225}
              y={450}
              width={195}
            />
            <SceneLabel
              text={input.zones[zoneIndex].label}
              fit={{
                slotId: `installations.${index}.zoneLabel`,
                fieldPath: ["zones", zoneIndex, "label"],
              }}
              x={45 + index * 225}
              y={496}
              width={195}
            />
          </g>
        );
      })}
    </g>
  );
}
