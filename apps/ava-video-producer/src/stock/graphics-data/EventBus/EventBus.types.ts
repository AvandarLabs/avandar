/** The row an endpoint stands in, named after its input field. */
export type BusSide = "producers" | "subscribers";

/** One card, placed in its row. */
export type BusEndpointPlace = Readonly<{
  side: BusSide;
  index: number;
  centerX: number;
}>;
