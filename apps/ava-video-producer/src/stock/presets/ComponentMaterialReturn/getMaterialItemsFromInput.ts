import type { Input } from "./ComponentMaterialReturn.schema";

/** The places a part may end in. */
export type MaterialDestination = "assembled" | "recycle" | "residue";

/** Where each route ends. */
const DESTINATIONS = {
  reuse: "assembled",
  repair: "assembled",
  replacement: "assembled",
  recycle: "recycle",
  residue: "residue",
} as const;

/** A replacement material item with its authored identity and mass. */
type ReplacementMaterialItem = {
  route: "replacement";
  destination: MaterialDestination;
  origin: "replacement";
  id: string;
  label: string;
  massKg: number;
};

/** Data for getMaterialItemsFromInput. */
type GetMaterialItemsResult = {
  origin: "returned";
  id: string;
  label: string;
  massKg: number;
  route: "reuse" | "repair" | "recycle" | "residue";
  destination: MaterialDestination;
};

/**
 * Canonical identities include source/replacement origin and one destination.
 */
export function getMaterialItemsFromInput(
  input: Readonly<Input>,
): Array<GetMaterialItemsResult | ReplacementMaterialItem> {
  return [
    ...input.parts.map((part) => {
      return {
        ...part,
        origin: "returned" as const,
        destination: DESTINATIONS[part.route],
      };
    }),
    ...input.replacementInputs.map((part) => {
      return {
        ...part,
        route: "replacement" as const,
        origin: "replacement" as const,
        destination: DESTINATIONS.replacement,
      };
    }),
  ];
}
