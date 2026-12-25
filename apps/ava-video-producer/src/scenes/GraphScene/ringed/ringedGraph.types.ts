import type { Point, Rect } from "../../layout/SceneGeometry";
import type { PacketSize } from "./getPacketSizeFromStroke";
import type { RingedColors } from "./makeRingedColorsFromScene";

/** Where and how large the label of one edge is drawn. */
export type RingedLabel = Readonly<{
  center: Point;
  width: number;
  height: number;
  fontSize: number;
}>;

/** One end of an edge, where a card sends or gets a packet. */
export type Port = Readonly<{
  /** Where the line meets the edge of the card. */
  point: Point;
  /** One pixel into the card, straight across its edge. */
  inward: Point;
  /** Length of the mark for an arrival, along the edge of the card. */
  markLength: number;
}>;

/** One edge of a graph whose packets are ringed, ready to draw. */
export type RingedEdge = Readonly<{
  start: Port;
  end: Port;
  packet: PacketSize;
  /** Length of the line that an arrowhead covers at `end`. */
  arrowLength: number;
  label: RingedLabel | undefined;
}>;

/** A line that takes up room, with half its thickness. */
export type Corridor = Readonly<{ start: Point; end: Point; reach: number }>;

/** What a graph with ringed packets is drawn from, on every frame alike. */
export type RingedGraph = Readonly<{
  /** The edges as drawn, by edge ID. */
  geometries: ReadonlyMap<string, RingedEdge>;
  colors: RingedColors;
}>;

/** Cards by node ID, in canvas pixels. */
export type NodeRects = ReadonlyMap<string, Rect>;
