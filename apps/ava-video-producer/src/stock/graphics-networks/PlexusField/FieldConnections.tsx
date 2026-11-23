import { Text } from "../../graphics-common/Text";
import { FieldConnection } from "./FieldConnection";
import type { Drawing } from "./PlexusField.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the field connections layer for PlexusField. */
export function FieldConnections(props: Readonly<Props>): ReactNode {
  return (
    <>
      <Text
        role="heading"
        x={props.textSlots[1].x}
        y={props.textSlots[1].y}
        slotContext={props.textSlots[1]}
      >
        {props.input.heading}
      </Text>
      {props.input.showConnections
        ? props.points.flatMap((source, sourceIndex) => {
            return props.points
              .slice(sourceIndex + 1)
              .map((target, targetOffset) => {
                return (
                  <FieldConnection
                    key={`${sourceIndex}-${targetOffset}`}
                    {...{
                      ...props,
                      source,
                      target,
                      sourceIndex,
                      targetOffset,
                    }}
                  />
                );
              });
          })
        : null}
    </>
  );
}
