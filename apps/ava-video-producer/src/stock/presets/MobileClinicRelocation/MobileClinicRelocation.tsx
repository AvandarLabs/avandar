import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClinicCaptions } from "./ClinicCaptions";
import { ClinicGlobeContext } from "./ClinicGlobeContext/ClinicGlobeContext";
import { ClinicLedger } from "./ClinicLedger/ClinicLedger";
import { ClinicMap } from "./ClinicMap";
import { ClinicRoster } from "./ClinicRoster/ClinicRoster";
import { RosterHeader } from "./ClinicRoster/RosterHeader";
import { getClinicLayoutFromInput } from "./getClinicLayoutFromInput";
import { getClinicSceneFromFrame } from "./getClinicSceneFromFrame";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./MobileClinicRelocation.schema";
import type { ReactNode } from "react";

/** Supplied sites, finite slots and explicit nullable assignments. */
export type Props = GraphicProps & { input: Input };

/**
 * One clinic closes, drives and opens at the second site. Then the roster
 * beside the map says who has which slot, which slots are free and who has
 * none.
 */
export function MobileClinicRelocation({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { ghost } = GraphicThemeHooks.useGraphicTokens().alpha;
  const layout = getClinicLayoutFromInput(input);
  const scene = getClinicSceneFromFrame({
    ...{ frame, motion, layout },
    trace: ghost,
  });
  return (
    <g>
      <g opacity={scene.setting}>
        <ClinicCaptions sceneLabel={input.sceneLabel} map={input.copy.map} />
        <ClinicMap
          sites={input.sites}
          places={layout.sites}
          clinic={scene.clinic}
          accent={accent}
        />
        <RosterHeader text={input.copy.clinic} accent={accent} />
        {input.view === "globe-to-local" && scene.globe > 0 ? (
          <ClinicGlobeContext opacity={scene.globe} />
        ) : undefined}
      </g>
      <ClinicRoster
        slots={input.slots}
        people={input.people}
        layout={layout.roster}
        scene={scene}
        accent={accent}
      />
      <ClinicLedger
        input={input}
        numBooked={layout.roster.bookings.length}
        opacity={scene.totals ?? 0}
        accent={accent}
      />
    </g>
  );
}
