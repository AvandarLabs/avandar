import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TAPE_Y, ZERO_X } from "../measurementLayout.constants";
import { ObserverName } from "./ObserverName";
import { TapeObserver } from "./TapeObserver";
import type { Input } from "../PublicWorksMeasurementCheck.schema";
import type { ReactNode } from "react";

type Props = { input: Input; endX: number; accent: string };

/** How far an observer stands from their end of the tape. */
const REACH = 30;
/** The name of whoever stays at zero, clear of the way of the other name. */
const HOLDER_NAME = { x: 128, y: 516, width: 158, maxLines: 5, bottom: 592 };
/** The other name, which keeps clear of that one and of the stage's edge. */
const PULLER_NAME = { y: 516, width: 240, maxLines: 4, bottom: 592 };
const PULLER_NAME_X = { least: 335, most: 792 };

/** Who stands where, with which hand on the tape, and their name's room. */
function _getPeople(endX: number) {
  const pullerX = endX + REACH;
  const pullerNameX = Math.min(
    PULLER_NAME_X.most,
    Math.max(PULLER_NAME_X.least, pullerX),
  );
  return [
    {
      hand: "right",
      handX: ZERO_X,
      personX: ZERO_X - REACH,
      nameRoom: HOLDER_NAME,
    },
    {
      hand: "left",
      handX: endX,
      personX: pullerX,
      nameRoom: { ...PULLER_NAME, x: pullerNameX },
    },
  ] as const;
}

/**
 * Two observers with the tape between them. One stays at zero, the other pulls
 * it along the structure and takes their name along.
 */
export function TapeObservers({
  input: { observers },
  endX,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const people = _getPeople(endX);
  const names = people.map(({ nameRoom }, index) => {
    return { ...nameRoom, text: observers[index].label };
  });
  const type = useRoomyType({ step: "xs", rooms: names });
  return (
    <g>
      <g data-tape="">
        <SteadyShape
          shape={{ kind: "line", x1: ZERO_X, y1: TAPE_Y, x2: endX, y2: TAPE_Y }}
          profile={sketch.shape}
          stroke={color.highlight}
          strokeWidth={strokeWidth}
        />
      </g>
      {people.map(({ nameRoom: _nameRoom, ...person }, index) => {
        return (
          <g key={person.hand}>
            <TapeObserver
              observerId={observers[index].id}
              {...person}
              accent={accent}
            />
            <ObserverName
              name={names[index]}
              personX={person.personX}
              {...{ index, type, accent }}
            />
          </g>
        );
      })}
    </g>
  );
}
