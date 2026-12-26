import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { TAB } from "./capacityPlaceHelpers";
import { ResourceTab } from "./ResourceTab";
import { getNameRoom, getNumberRoom } from "./tabRoomHelpers";
import type { CapacityState } from "./useCapacityState";
import type { Input } from "./WorkspaceCapacityExtension.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  state: CapacityState;
  accent: string;
  collection: "existingResources" | "requestedResources";
};

/** The sizes of all numbers and of all names, the same on every tab. */
function useTabTypes(resources: ReadonlyArray<{ label: string }>) {
  return {
    number: useFittingType({
      step: "xs",
      rooms: resources.map((_, place) => {
        return getNumberRoom({ place, y: 0 });
      }),
    }),
    name: useFittingType({
      step: "3xs",
      rooms: resources.map(({ label }) => {
        return getNameRoom({ name: label, y: 0 });
      }),
    }),
  };
}

/**
 * The tabs that have a place, or those that ask for one. Each of these stands
 * right under the next free place, so it only has to move up.
 */
export function ResourceTabs({
  input,
  state,
  accent,
  collection,
}: Readonly<Props>): ReactNode {
  const { existingResources, requestedResources } = input;
  const types = useTabTypes([...existingResources, ...requestedResources]);
  const isThere = collection === "existingResources";
  return (
    <g>
      {input[collection].map((resource, index) => {
        const pose = isThere
          ? { place: index, y: TAB.seatedY, isSeated: true }
          : {
              place: existingResources.length + index,
              ...state.requests[index],
            };
        return (
          <ResourceTab
            key={resource.id}
            {...{ resource, collection, index, types, accent, ...pose }}
            isNamed={input.showResourceLabels}
          />
        );
      })}
    </g>
  );
}
