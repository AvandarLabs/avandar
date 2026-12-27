/** New sizes or positions for the node that starts at `position`. */
export type LayoutChange = {
  position: number;
  attributes: Readonly<Record<string, number | null>>;
};
