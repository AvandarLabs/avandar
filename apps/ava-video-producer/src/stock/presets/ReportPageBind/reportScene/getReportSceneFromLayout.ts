import { Motion } from "../../../../motion";
import { getForwardProgress } from "../../../primitives/getForwardProgress/getForwardProgress";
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

/** The header strip at one frame, inside the same group as the pages. */
export type ReportHeaderPose = {
  x: number;
  paperWidth: number;
  opacity: number;
};

/** Everything that changes from frame to frame. */
export type ReportScene = {
  header: ReportHeaderPose;
  scaffoldOpacity: number;
  pages: ReportPagePose[];
  /** How far the header and every page have dropped together. */
  groupY: number;
  trayOpacity: number;
  /** Whether the tray holds the report. */
  isLipClosed: boolean;
  contactOpacity: number;
};

/** A paper on its way from its loose left edge and width to the bound ones. */
function _getPaperPose({
  binding,
  loose,
  bound,
}: Readonly<{ binding: number; loose: number; bound: number }>) {
  return {
    x: Motion.mix({ t: binding, from: loose, to: bound }),
    paperWidth: Motion.mix({
      t: binding,
      from: PAPER_WIDTH.loose,
      to: PAPER_WIDTH.bound,
    }),
  };
}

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
    return getForwardProgress({ frame, ...span, easing: schedule.landing });
  };
  const lastBind = schedule.binds[schedule.binds.length - 1];
  const headerOpacity = reveal(schedule.header);
  const isLipClosed = frame >= schedule.contact.from;
  return {
    header: {
      ..._getPaperPose({
        ...layout.header.x,
        binding: travel(schedule.binds[0]),
      }),
      opacity: headerOpacity,
    },
    scaffoldOpacity: headerOpacity * (1 - travel(lastBind)),
    pages: layout.pages.map(({ loose, bound }, index) => {
      const binding = travel(schedule.binds[index]);
      return {
        ..._getPaperPose({ binding, loose: loose.x, bound: bound.x }),
        y: Motion.mix({ t: binding, from: loose.y, to: bound.y }),
        binding,
        opacity: reveal(schedule.excerpts[index]),
        numberOpacity: reveal(schedule.numbers[index]),
      };
    }),
    groupY: layout.travel * travel(schedule.drop),
    trayOpacity: reveal(schedule.tray),
    isLipClosed,
    contactOpacity: isLipClosed ? 1 - reveal(schedule.contact) : 0,
  };
}
