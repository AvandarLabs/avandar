/*
 * Two diagrams under two titles, joined by a dissolve that sets no other
 * option. Tests patch it to study one option at a time.
 */

/** The props of a continuity shot, as a storyboard spells them. */
export const PLAIN_DISSOLVE = {
  /** The names a gallery files the shot under. */
  title: "Plain dissolve",
  /** The kind of motion the shot shows. */
  category: "motion-motion",
  /** The note that calls the data fictional. */
  evidence: "Fictional demonstration data",
  /** A network of names, then a table of matching fields. */
  beats: [
    {
      id: "network",
      title: "Name what a case is related to.",
      subtitle: "Lines join the case to its attributes.",
      duration: 240,
      transition: { kind: "cut", frames: 0 },
      content: {
        kind: "stock",
        settleFrame: 150,
        request: {
          preset: "network-graph",
          schemaVersion: 1,
          input: {
            nodes: [
              { x: 480, y: 288, label: "Case", detail: "ENTITY" },
              { x: 235, y: 190, label: "Identifier" },
              { x: 715, y: 410, label: "Facility" },
            ],
            edges: [
              [1, 0],
              [0, 2],
            ],
            showPackets: true,
          },
        },
      },
    },
    {
      id: "mapping",
      title: "Match source columns to attributes.",
      subtitle: "Each column takes the name the case gives it.",
      duration: 240,
      transition: { kind: "dissolve", frames: 24 },
      content: {
        kind: "stock",
        settleFrame: 150,
        request: {
          preset: "schema-mapping",
          schemaVersion: 1,
          input: {
            mappings: [
              { source: "case_id", target: "Identifier", type: "string" },
              { source: "onset_date", target: "Onset", type: "date" },
            ],
            sourceLabel: "Source columns",
            targetLabel: "Case attributes",
            showChecks: true,
          },
        },
      },
    },
  ],
};
