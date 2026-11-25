import {
  headingMessages,
  ledgerMessage,
} from "../WideTableToObservations.controls";
import {
  countWideTableOmittedCells,
  type WideTableFramePose,
} from "../WideTableToObservationsTextGeometry";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { WideTableBuildContext } from "./getWideTableStripEntries";

/** Spec for one stationary caption, heading, ledger, or source-guide slot. */
export type WideTableStaticSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  group: "caption" | "heading" | "source";
  isVisible: (pose: Readonly<WideTableFramePose>) => boolean;
};

const HEADING_COLUMNS = [
  { key: "subject", x: 62, width: 180 },
  { key: "measure", x: 280, width: 200 },
  { key: "value", x: 502, width: 190 },
  { key: "unit", x: 712, width: 186 },
] as const;

function _isGuideVisible(pose: Readonly<WideTableFramePose>): boolean {
  return pose.sourceGuidesVisible;
}

function _isHeadingVisible(pose: Readonly<WideTableFramePose>): boolean {
  return pose.ledgerHeadingsVisible;
}

function _createCopySpec(
  key: "context" | "source" | "result",
  text: string,
  y: number,
  fontSize: 14 | 18,
  isVisible: WideTableStaticSpec["isVisible"],
): WideTableStaticSpec {
  return {
    slotId: `copy.${key}`,
    fieldPath: ["copy", key],
    text,
    x: 52,
    y,
    width: 856,
    fontSize,
    maxLines: 2,
    group: "caption",
    isVisible,
  };
}

function _getCopySpecs(
  context: Readonly<WideTableBuildContext>,
): WideTableStaticSpec[] {
  const { copy } = context.input;
  return [
    _createCopySpec("context", copy.context, 40, 18, (pose) => {
      return pose.rootVisible;
    }),
    _createCopySpec("source", copy.source, 96, 14, (pose) => {
      return pose.rootVisible && pose.frame < 111;
    }),
    _createCopySpec("result", copy.result, 96, 14, (pose) => {
      return pose.rootVisible && pose.frame >= 111;
    }),
  ];
}

function _getHeadingAndLedgerSpecs(
  context: Readonly<WideTableBuildContext>,
): WideTableStaticSpec[] {
  const omitted = countWideTableOmittedCells(context.input);
  const headings: WideTableStaticSpec[] = HEADING_COLUMNS.map(
    ({ key, x, width }) => {
      return {
        slotId: `headings.${key}`,
        fieldPath: [],
        text: headingMessages[key].message,
        x,
        y: 130,
        width,
        fontSize: 12,
        maxLines: 1,
        group: "heading",
        isVisible: _isHeadingVisible,
      };
    },
  );
  return [
    ...headings,
    {
      slotId: "ledger.omitted",
      fieldPath: [],
      text: `${ledgerMessage.message}: ${omitted}`,
      x: 52,
      y: 570,
      width: 856,
      fontSize: 14,
      maxLines: 1,
      group: "caption",
      isVisible: _isHeadingVisible,
    },
  ];
}

function _getMeasureGuideSpecs(
  context: Readonly<WideTableBuildContext>,
): WideTableStaticSpec[] {
  return context.input.measures.flatMap((measure, index) => {
    return [
      {
        slotId: `source.measures.${index}.label`,
        fieldPath: ["measures", index, "label"],
        text: measure.label,
        x: 360 + index * 280,
        y: 132,
        width: 244,
        fontSize: 12,
        maxLines: 2,
        group: "source",
        isVisible: _isGuideVisible,
      },
      {
        slotId: `source.measures.${index}.unit`,
        fieldPath: ["measures", index, "unit"],
        text: measure.unit,
        x: 360 + index * 280,
        y: 165,
        width: 244,
        fontSize: 12,
        maxLines: 2,
        group: "source",
        isVisible: _isGuideVisible,
      },
    ];
  });
}

function _getSubjectGuideSpecs(
  context: Readonly<WideTableBuildContext>,
): WideTableStaticSpec[] {
  return context.input.subjects.map((subject, index) => {
    return {
      slotId: `source.subjects.${index}.label`,
      fieldPath: ["subjects", index, "label"],
      text: subject.label,
      x: 52,
      y: 213 + index * 112,
      width: 264,
      fontSize: 16,
      maxLines: 3,
      group: "source",
      isVisible: _isGuideVisible,
    };
  });
}

/** Returns specs for every stationary caption, heading, ledger, and guide. */
export function getWideTableStaticSpecs(
  context: Readonly<WideTableBuildContext>,
): WideTableStaticSpec[] {
  return [
    ..._getCopySpecs(context),
    ..._getHeadingAndLedgerSpecs(context),
    ..._getMeasureGuideSpecs(context),
    ..._getSubjectGuideSpecs(context),
  ];
}
