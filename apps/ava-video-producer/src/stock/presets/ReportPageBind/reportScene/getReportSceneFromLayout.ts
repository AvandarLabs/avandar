import { Motion } from "../../../../motion";
import { getForwardProgress } from "../getForwardProgress/getForwardProgress";
import { PAPER_WIDTH } from "./reportScene.constants";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ReportLayout } from "./getReportLayoutFromInput";
import type { ReportSchedule, Span } from "./getReportScheduleFromMotion";

/** One page at one frame, inside the group that carries the report. */
export type ReportPagePose = {
  x: number;
  y: number;
  paperWidth: number;
  /** 0 for a loose excerpt, 1 for a bound page. */
  binding: number;
  opacity: number;
  numberOpacity: number;
};

/** Everything that changes from frame to frame. */
export type ReportScene = {
  headerOpacity: number;
  scaffoldOpacity: number;
  pages: ReportPagePose[];
  /** How far the header and every page have dropped together. */
  groupY: number;
  trayOpacity: number;
  contactOpacity: number;
};

/**
 * The report's picture at one frame: header, pages, the one offset that
 * carries them all, and the tray. Every component of `ReportPageBind` draws
 * from this value, so none of them keeps a clock of its own.
 */
export function getReportSceneFromLayout({
  frame,
  layout,
  schedule,
  motion,
}: Readonly<{
  frame: number;
  layout: ReportLayout;
  schedule: ReportSchedule;
  motion: VideoMotion;
}>): ReportScene {
  const reveal = (span: Span) => {
    return getForwardProgress({ frame, ...span, easing: motion.reveal.easing });
  };
  const travel = (span: Span) => {
    return getForwardProgress({ frame, ...span, easing: motion.travel.easing });
  };
  const lastBind = schedule.binds[schedule.binds.length - 1];
  const headerOpacity = reveal(schedule.header);
  return {
    headerOpacity,
    scaffoldOpacity: headerOpacity * (1 - travel(lastBind)),
    pages: layout.pages.map(({ loose, bound }, index) => {
      const binding = travel(schedule.binds[index]);
      return {
        x: Motion.mix({ t: binding, from: loose.x, to: bound.x }),
        y: Motion.mix({ t: binding, from: loose.y, to: bound.y }),
        paperWidth: Motion.mix({
          t: binding,
          from: PAPER_WIDTH.loose,
          to: PAPER_WIDTH.bound,
        }),
        binding,
        opacity: reveal(schedule.excerpts[index]),
        numberOpacity: reveal(schedule.numbers[index]),
      };
    }),
    groupY: layout.travel * travel(schedule.drop),
    trayOpacity: reveal(schedule.tray),
    contactOpacity:
      frame < schedule.contact.from ? 0 : 1 - reveal(schedule.contact),
  };
}
