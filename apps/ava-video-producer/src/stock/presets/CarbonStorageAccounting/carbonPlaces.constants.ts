/** Where the plant and the account stand on the 960 by 600 stage. */
export const CARBON_PLACES = {
  /** The air over the plant. The gas comes from here and leaves to here. */
  air: { x: 50, y: 138, width: 450, height: 28 },
  /** What the reporting period counts as the plant. */
  boundary: { left: 50, top: 176, right: 500, bottom: 552 },
  /** The pipe from the air through the tower down to the valve. */
  inlet: { x: 262, width: 25 },
  /** What the capture unit looks like: a box around the inlet. */
  tower: { x: 226, y: 200, width: 72, height: 62 },
  /** Where the inlet ends at the gate, and the wheel that opens it. */
  valve: { y: 304, wheel: { x: 236, y: 306, radius: 7 } },
  /** The way back to the air: down from the valve, across, and up. */
  release: { turn: 344, riser: 344 },
  /** The outline of the vessel. */
  vessel: { x: 222, y: 410, width: 264, height: 106 },
  /** The ground over a buried vessel, and under one that stands on it. */
  ground: { buried: 398, standing: 540, left: 206, right: 492 },
  /** The operator's shoulder. */
  operator: { x: 208, y: 300, size: 42 },
  /** The columns of an amount beside the inlet, the release and the vessel. */
  amounts: {
    width: 130,
    captured: { x: 62, y: 196, bottom: 330 },
    released: { x: 364, y: 196, bottom: 330 },
    retained: { x: 62, y: 424, bottom: 540 },
  },
  /** The account beside the plant. */
  account: { x: 540, width: 380 },
  /** The operations: first baseline, steps, and the line under each. */
  rows: { y: 164, step: 62, ribbon: 40, thickest: 8 },
  /** The subtraction under the rows, in three columns. */
  net: { y: 382, bottom: 530, column: 108, step: 136 },
} as const;
