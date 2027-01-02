import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt.ts";

/**
 * SHA-256 of prompt v1's instructions (everything before DATASETS), as
 * first shipped. Tabs opened before a deploy still request v1, so any
 * change to its text, including to the rules v1 and v2 share, fails here.
 */
export const V1_INSTRUCTIONS_SHA256 =
  "23d53c25615269437123e9c8323987fa92732b318ee3401cdb3416a50e6b6c4b";

/**
 * SHA-256 of prompt v2's instructions (everything before DATASETS), as
 * shipped on 2026-11-09. Tabs opened before a deploy still request v2.
 */
export const V2_INSTRUCTIONS_SHA256 =
  "99ccfa97cf7b7516cf31eb90cd72ec64ce4dbb8b401c2f342054438f1cdb25a4";

/**
 * SHA-256 of prompt v3's instructions (everything before DATASETS), as
 * shipped on 2026-11-09. Tabs opened before a deploy still request v3.
 */
export const V3_INSTRUCTIONS_SHA256 =
  "251d390134571b4ab6200d01a9641fae13cd9eda35909f6def1ceee9e6ec824b";

/**
 * SHA-256 of prompt v4's instructions (everything before DATASETS), as
 * shipped with the plugin tools on 2026-11-11. Tabs opened before a deploy
 * still request v4.
 */
export const V4_INSTRUCTIONS_SHA256 =
  "0c7547581f90d48f9073bf4cc9e2d56799a19c2e579408a99e917244864d3fe2";

/**
 * SHA-256 of prompt v5's instructions (everything before DATASETS), as
 * shipped. Converted columns change only the DATASETS block, never this.
 */
export const V5_INSTRUCTIONS_SHA256 =
  "177fb5d6a2048ea0e8a0a3bbb25ebcec8ca2daefd35fc30ec33b9de8fcb3bb7f";

/**
 * SHA-256 of the v6 instruction text before the DATASETS block, used to
 * detect accidental v6 prompt edits.
 */
export const V6_INSTRUCTIONS_SHA256 =
  "79f4b8e176be540bea46c67ad736697587cab841f6c168a1175af54b55713975";

/**
 * SHA-256 of prompt v7's instructions (everything before DATASETS), as
 * shipped. Tabs opened before a deploy still request v7.
 */
export const V7_INSTRUCTIONS_SHA256 =
  "28a5bb95ab5f0847ba351ee8e93c9d599e4b8bfd9f769a5037e2dfb916781fd1";

/** Standard two-dataset fixture shared across system prompt tests. */
export const DATASETS: DataAgentDataset[] = [
  {
    id: "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb",
    name: "cases.csv",
    columns: [
      { name: "state", dataType: "varchar" },
      { name: "date", dataType: "date" },
      { name: "cases", dataType: "bigint" },
    ],
  },
  {
    id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
    name: "deaths.csv",
    columns: [{ name: "deaths", dataType: "double" }],
  },
];

/** A line list whose GENDER and CaseNo columns have code lists attached. */
export const CODED_DATASETS: DataAgentDataset[] = [
  {
    id: "cccccccc-3333-4333-8333-cccccccccccc",
    name: "Bronx line list",
    columns: [
      {
        name: "CaseNo",
        dataType: "varchar",
        codes: {
          direction: "decode" as const,
          pairs: [],
          description: "Case number from the county.",
        },
      },
      {
        name: "GENDER",
        dataType: "bigint",
        codes: {
          direction: "decode" as const,
          pairs: [
            {
              code: "1",
              label: "Male",
              acceptedSpellings: [],
              isMissing: false,
            },
            {
              code: "2",
              label: "Female",
              acceptedSpellings: [],
              isMissing: false,
            },
            { code: "9", label: "", acceptedSpellings: [], isMissing: true },
          ],
          description: "Sex recorded on the case report.",
        },
      },
      { name: "onset_dt", dataType: "date" },
    ],
  },
];
