import { SeedContainers } from "./SeedContainers/SeedContainers";
import { SEED_CUES } from "./seedCues.constants";
import { SeedCultivator } from "./SeedCultivator/SeedCultivator";
import { SeedHeader } from "./SeedHeader/SeedHeader";
import { SeedSmallPrint } from "./SeedHeader/SeedSmallPrint";
import { SeedMaterial } from "./SeedMaterial/SeedMaterial";
import { CarriedAmount } from "./SeedPlaceLabels/CarriedAmount";
import { SeedPlaceLabels } from "./SeedPlaceLabels/SeedPlaceLabels";
import { SeedSplitBar } from "./SeedPlaceLabels/SeedSplitBar";
import { useSeedRows } from "./SeedPlaceLabels/useSeedRows";
import { SeedPlot } from "./SeedPlot/SeedPlot";
import { useSeedScene } from "./useSeedScene/useSeedScene";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SavedSeedSeasonReturn.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A harvest is split into what is for use and what is kept as seed. The kept
 * part is stored, some of it may be lost, and some of it is sown in the same
 * bed a season later. A bar at the end accounts for all that was kept.
 */
export function SavedSeedSeasonReturn({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { balances, furrowX, ledger, lid, pose, shares, stubble } =
    useSeedScene({ frame, input });
  const rows = useSeedRows({ input, balances });
  const { carried, placed } = ledger;
  return (
    <g>
      <SeedHeader {...{ accent, frame, input }} />
      <SeedPlot {...{ accent, furrowX, stubble }} />
      <SeedContainers {...{ accent, lid }} />
      <SeedMaterial {...{ frame, shares }} />
      <SeedCultivator {...{ accent, pose }} mode={input.cultivator.mode} />
      <SeedPlaceLabels {...{ accent, frame, input, placed, rows }} />
      {carried && pose.hand && input.showQuantities ? (
        <CarriedAmount
          hundredths={carried.amount}
          unit={input.crop.unitLabel}
          hand={pose.hand}
        />
      ) : undefined}
      {frame >= SEED_CUES.account && balances.reserve > 0 ? (
        <SeedSplitBar {...{ input, balances, rows }} />
      ) : undefined}
      <SeedSmallPrint text={input.evidenceLabel} type={rows.print.type} />
    </g>
  );
}
