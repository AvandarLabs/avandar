import { useMemo } from "react";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getReportLayoutFromInput,
  type ReportLayout,
} from "./reportScene/getReportLayoutFromInput";
import {
  getReportSceneFromLayout,
  type ReportScene,
} from "./reportScene/getReportSceneFromLayout";
import { getReportScheduleFromMotion } from "./reportScene/getReportScheduleFromMotion";
import type { Input } from "./ReportPageBind.schema";

/**
 * The report's fixed layout and its picture at one frame, for
 * `ReportPageBind` to hand to the header, the pages and the tray. Copy is
 * measured once per input and theme, not once per frame.
 */
export function useReportScene({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): {
  layout: ReportLayout;
  scene: ReportScene;
} {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const layout = useMemo(() => {
    return getReportLayoutFromInput({ input, role });
  }, [input, role]);
  const numPages = input.sections.length;
  const schedule = useMemo(() => {
    return getReportScheduleFromMotion({ motion, numPages });
  }, [motion, numPages]);
  return {
    layout,
    scene: getReportSceneFromLayout({ frame, layout, schedule, motion }),
  };
}
