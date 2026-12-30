import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "./GrievanceRemedyRetest.schema";
import type { RemedyScene } from "./useRemedyScene";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<RemedyScene, "response"> & { frame: number; input: Input };

/** The frames from which the words for the repair and the test are true. */
const CUES = { repair: 78, test: 88 };

const HEADING = { x: 48, y: 38, width: 864, maxLines: 1, bottom: 62 };
/** Over the object. */
const OBJECT = {
  x: 480,
  y: 166,
  width: 260,
  maxLines: 3,
  bottom: 220,
  anchor: "middle",
} as const;
/** Over each person's head, and reaching away from the object. */
const NAME = { y: 306, width: 311, maxLines: 3, bottom: 345 };
const RESIDENT_NAME = { ...NAME, x: 390, anchor: "end" } as const;
const WORKER_NAME = { ...NAME, x: 601 };
/** Beside the resident, up to the shapes in front of them. */
const RESIDENT_LINE = {
  x: 291,
  width: 243,
  maxLines: 4,
  anchor: "end",
} as const;
const ISSUE = { ...RESIDENT_LINE, y: 366, bottom: 414 };
const TEST = { ...RESIDENT_LINE, y: 428, bottom: 476 };
const ANSWER = { ...RESIDENT_LINE, y: 492, bottom: 592, maxLines: 5 };
/** Beside the worker, level with the issue that they see to. */
const REPAIR = { x: 698, width: 214, maxLines: 5, y: 366, bottom: 470 };

/** The input's field for an answer. */
const ANSWER_FIELDS = {
  accepted: "accepted",
  "not-accepted": "notAccepted",
  pending: "pending",
} as const;

/** One label, the field its words come from, and its first frame. */
type Line = ComponentProps<typeof RoomyLabel>;
type Words = Omit<Line, "type" | "fit"> & {
  fieldPath: string[];
  cue?: number;
};

/** The names, and what has been done, each beside whoever it is about. */
function _getLines({ labels, people, testResults }: Input): Words[] {
  const isTested = testResults.after !== "not-tested";
  return [
    {
      ...RESIDENT_NAME,
      text: people.participant,
      fieldPath: ["people", "participant"],
    },
    { ...WORKER_NAME, text: people.worker, fieldPath: ["people", "worker"] },
    { ...ISSUE, text: labels.issue, fieldPath: ["labels", "issue"] },
    {
      ...REPAIR,
      text: labels.repair,
      fieldPath: ["labels", "repair"],
      cue: CUES.repair,
    },
    ...(isTested
      ? [
          {
            ...TEST,
            text: labels.test,
            fieldPath: ["labels", "test"],
            cue: CUES.test,
          },
        ]
      : []),
  ];
}

type GroupedWords = { type: Line["type"]; words: Words[] };

/**
 * Every label of the scene, with the type its group has room for. The answer
 * takes the size that all three answers have room for.
 */
function useWordGroups({
  input,
  response,
}: Readonly<Omit<Props, "frame">>): GroupedWords[] {
  const { labels, object } = input;
  const heading = {
    ...HEADING,
    text: labels.example,
    fieldPath: ["labels", "example"],
  };
  const objectName = {
    ...OBJECT,
    text: object.label,
    fieldPath: ["object", "label"],
  };
  const lines = _getLines(input);
  const answers = Object.values(ANSWER_FIELDS).map((field) => {
    return { ...ANSWER, text: labels[field], fieldPath: ["labels", field] };
  });
  const answer = answers[Object.keys(ANSWER_FIELDS).indexOf(response)];
  const headingType = useRoomyType({
    step: "xl",
    rooms: [heading, ...answers],
  });
  const objectType = useRoomyType({ step: "md", rooms: [objectName] });
  const lineType = useRoomyType({ step: "xs", rooms: lines });
  return [
    { type: headingType, words: [heading, answer] },
    { type: objectType, words: [objectName] },
    { type: lineType, words: lines },
  ];
}

/** Each word beside whoever it is about, once it has come true. */
export function RemedyWords({ frame, ...scene }: Readonly<Props>): ReactNode {
  const groups = useWordGroups(scene);
  return (
    <g>
      {groups.flatMap(({ type, words }) => {
        return words.map(({ fieldPath, cue = 0, ...label }) => {
          const slotId = fieldPath.join(".");
          return frame >= cue ? (
            <RoomyLabel
              key={slotId}
              {...label}
              type={type}
              fit={{ slotId, fieldPath }}
            />
          ) : undefined;
        });
      })}
    </g>
  );
}
