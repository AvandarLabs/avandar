/**
 * Authored actor, stamp and ledger coordinates shared by layout and drawing.
 */
export const AttributionGeometry = {
  actorCircle: { cx: 85, r: 18 },
  collaboratorY: (index: number): number => {
    return 170 + index * 160;
  },
  eventStampY: (index: number): number => {
    return 170 + index * 82;
  },
  eventSourceY: (
    phase: "shared" | "individual",
    personIndex: number,
  ): number => {
    return phase === "shared"
      ? 275
      : AttributionGeometry.collaboratorY(personIndex);
  },
  ledger: { x: 555, y: 110, width: 360, height: 365 },
  eventLabelY: (index: number): number => {
    return 135 + index * 82;
  },
  stamp: { width: 215, height: 60, textX: 12, textY: 22, textWidth: 190 },
  imprint: {
    width: 325,
    height: 43,
    y: -9,
    textX: 10,
    textY: 7,
    textWidth: 305,
  },
};
