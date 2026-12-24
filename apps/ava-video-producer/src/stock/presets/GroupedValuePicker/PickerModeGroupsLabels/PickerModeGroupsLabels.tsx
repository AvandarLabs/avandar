import { propEq } from "@avandar/utils";
import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  FOOT_WIDTH,
  getPickerCountText,
  getPickerGroupTitle,
  getPickerWordsHeight,
  NAME_GAP,
} from "../getPickerBoardFromInput";
import { PICKER_BAY } from "../getPickerGroupsFromInput";
import { PICKER_CUES } from "../pickerCues.constants";
import type { LabelRoom } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { LabelCard } from "../../../primitives/RoomyLabel/useCardInk";
import type { PickerBoard } from "../getPickerBoardFromInput";
import type { PickerValueGroup } from "../getPickerGroupsFromInput";
import type { Input } from "../GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  board: PickerBoard;
  group: PickerValueGroup;
  isWinner: boolean;
  /** The frame the group is complete on. */
  lastContact: number;
  radius: number;
};

const LEFT = 9;
/** Letters stay this far above the foot of their bay. */
const FOOT_INSET = 6;
/** Between the last line of a name and the room of the count. */
const NAME_MARGIN = 2;
/** How far the edge of a bay reaches into it. */
const EDGE_REACH = 0.5;
const MOST_LINES = 5;
const COUNT_FIT = {
  slotId: "groups.winner.count",
  fieldPath: ["labels", "countUnit"],
};

type FootRooms = {
  title: LabelRoom;
  words: LabelRoom;
  /** What both have in common. */
  shared: { x: number; card: LabelCard };
};

/** The rooms of the words under the copies: the value, then its count. */
function useFootRooms({
  input,
  board: { titleSize, wordSize },
  group,
  isWinner,
}: Readonly<Pick<Props, "input" | "board" | "group" | "isWinner">>): FootRooms {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { value, x, y, height, slotTop, pitch, count } = group;
  const text = getPickerGroupTitle({ input, value });
  const footTop = slotTop + pitch * count;
  const titleHeight =
    getPickerWordsHeight({ role, text, fontSize: titleSize }) ?? 0;
  const wordsTop = footTop + titleHeight + NAME_GAP;
  const foot = y + height - FOOT_INSET;
  const common = { width: FOOT_WIDTH, maxLines: MOST_LINES };
  return {
    title: {
      ...common,
      text,
      y: footTop + titleSize,
      bottom: isWinner ? wordsTop - NAME_MARGIN : foot,
    },
    words: {
      ...common,
      text: getPickerCountText({ input, group }),
      y: wordsTop + wordSize,
      bottom: foot,
    },
    shared: { x: x + LEFT, card: "surface" },
  };
}

/**
 * Names the value a bay stands for once all of its copies are in, so that no
 * copy ever passes over the words. The winner also says how often its value
 * was recorded, which is not the value itself.
 */
export function PickerModeGroupsLabels(props: Readonly<Props>): ReactNode {
  const { input, frame, board, group, isWinner, lastContact, radius } = props;
  const { title, words, shared } = useFootRooms(props);
  const { value, x: left, y: top, height } = group;
  const index = input.observations.findIndex(propEq("value", value));
  const box = { left, top, height, radius, stroke: EDGE_REACH };
  const container = { ...box, width: PICKER_BAY.width };
  const valuePath = ["observations", index, "value"];
  const fieldPath = value === null ? ["labels", "missing"] : valuePath;
  return (
    <>
      <CueFadeIn
        frame={frame}
        cue={lastContact}
        last={PICKER_CUES.tie}
        step="press"
      >
        <RoomyLabel
          {...title}
          {...shared}
          type={{ fontSize: board.titleSize, drop: 0 }}
          fit={{ slotId: `groups.${index}.label`, fieldPath, container }}
        />
      </CueFadeIn>
      {isWinner ? (
        <CueFadeIn
          data-winning-count={group.count}
          frame={frame}
          cue={PICKER_CUES.winner}
          last={PICKER_CUES.winnerEnd}
          step="exit"
        >
          <RoomyLabel
            {...words}
            {...shared}
            type={{ fontSize: board.wordSize, drop: 0 }}
            fit={{ ...COUNT_FIT, container }}
          />
        </CueFadeIn>
      ) : null}
    </>
  );
}
