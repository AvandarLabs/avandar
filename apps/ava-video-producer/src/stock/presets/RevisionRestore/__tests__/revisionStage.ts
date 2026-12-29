import { propEq } from "@avandar/utils";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { RevisionRestore } from "../RevisionRestore";
import { DEFAULT_INPUT, FIXTURES } from "../RevisionRestore.fixtures";
import { inputSchema, type Input } from "../RevisionRestore.schema";
import { getInkFromMarkup, type FrameInk } from "./SvgInk";
import { getThemeSource } from "./themeStage";

const PRESET_ID = "revision-restore";

function _getFixture(fixtureId: string): Input {
  return FIXTURES.find(propEq("id", fixtureId))!.input;
}

const FOUR_CARDS = _getFixture("dense");
const WIDEST_HEADING = {
  ...DEFAULT_INPUT.statusLabels,
  history: "@".repeat(28),
};

/** Schema-checked inputs that cover every history size and switch. */
export const INPUTS: Readonly<Record<string, Input>> = Object.fromEntries(
  Object.entries({
    default: DEFAULT_INPUT,
    "restore Draft B": { ...DEFAULT_INPUT, restoreRevisionId: "v2" },
    minimum: _getFixture("minimum"),
    dense: FOUR_CARDS,
    changed: _getFixture("changed"),
    "one line from three": {
      ...DEFAULT_INPUT,
      surface: "slate",
      showStorageDrawer: false,
      showVersionLabels: false,
      showChangedLines: false,
      restoreRevisionId: "",
      revisions: [
        { id: "", label: "Old", content: ["Only line"] },
        { id: "空 間", label: "Later", content: ["One", "Two", "Three"] },
      ],
    },
    "three lines from one": {
      ...DEFAULT_INPUT,
      restoreRevisionId: "old",
      revisions: [
        { id: "old", label: "Old", content: ["One", "Two", "Three"] },
        { id: "later", label: "Later", content: ["Only line"] },
      ],
    },
    "second card under the widest heading": {
      ...DEFAULT_INPUT,
      restoreRevisionId: "v2",
      statusLabels: WIDEST_HEADING,
    },
    "first card under the widest heading": {
      ...DEFAULT_INPUT,
      statusLabels: WIDEST_HEADING,
    },
    "third of four cards": {
      ...FOUR_CARDS,
      restoreRevisionId: "v 2",
      statusLabels: WIDEST_HEADING,
      revisions: FOUR_CARDS.revisions.map((revision, index) => {
        return {
          ...revision,
          label: "@".repeat(18),
          content: ["@@@@@@@ @@@@@@@@@@@@@@ @", "@".repeat(24), `${index}`],
        };
      }),
    },
  }).map(([name, input]) => {
    return [name, inputSchema.parse(input)];
  }),
);

type StageOptions = {
  frame: number;
  inputName?: string;
  themeName?: string;
};

/** One frame's element for a named input and theme. */
export function makeRevisionElement({
  frame,
  inputName = "default",
  themeName = "classic",
}: Readonly<StageOptions>): ReactElement {
  return createElement(VideoThemeProvider, {
    source: getThemeSource({ themeName, presetId: PRESET_ID }),
    element: "none",
    children: createElement(RevisionRestore, {
      frame,
      input: INPUTS[inputName],
      accent: "#aabbcc",
      id: "revision-stage",
    }),
  });
}

/** One frame's SVG markup, drawn on its own. */
export function drawRevision(options: Readonly<StageOptions>): string {
  return renderToStaticMarkup(
    createElement("svg", {}, makeRevisionElement(options)),
  );
}

/** One frame read back as painted shapes and texts. */
export function getRevisionInk(options: Readonly<StageOptions>): FrameInk {
  return getInkFromMarkup(drawRevision(options));
}

/** The lines of a named input before and after the restore. */
export function getContents(inputName: string): {
  previous: string;
  restored: string;
} {
  const { revisions, restoreRevisionId } = INPUTS[inputName];
  return {
    previous: revisions.at(-1)!.content.join("|"),
    restored: revisions
      .find(propEq("id", restoreRevisionId))!
      .content.join("|"),
  };
}
