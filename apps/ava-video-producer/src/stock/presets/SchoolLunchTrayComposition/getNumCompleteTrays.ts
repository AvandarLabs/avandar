import type { Input } from "./SchoolLunchTrayComposition.schema";

/** How many trays have every planned component, by the IDs of components. */
export function getNumCompleteTrays({
  plannedComponents,
  trays,
}: Readonly<Pick<Input, "plannedComponents" | "trays">>): number {
  return trays.filter(({ componentIds }) => {
    const servedIds = new Set(componentIds);
    return plannedComponents.every(({ id }) => {
      return servedIds.has(id);
    });
  }).length;
}
