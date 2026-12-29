import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { CommunityCoordinationTable } from "../CommunityCoordinationTable";
import { communityCoordinationTableContract } from "../CommunityCoordinationTable.contract";
import {
  DEFAULT_INPUT,
  CHANGED_INPUT,
  fixtures,
  invalidInputs,
  DENSE_INPUT,
  MINIMUM_INPUT,
} from "../CommunityCoordinationTable.fixtures";
import { inputSchema, type Input } from "../CommunityCoordinationTable.schema";
import { registerCoordinationReviewAssertions } from "./registerCoordinationReviewAssertions";

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: typeof DEFAULT_INPUT }>): string {
  return renderToStaticMarkup(
    createElement(CommunityCoordinationTable, {
      frame,
      input,
      accent: "#9fefca",
      id: "test",
    }),
  );
}

test("only supplied team reassignment moves and open requests survive", () => {
  const markup = _render({ frame: 150 });
  assert.equal(
    (markup.match(/data-team=/g) ?? []).length,
    DEFAULT_INPUT.teams.length,
  );
  assert.equal((markup.match(/data-team-moved="true"/g) ?? []).length, 1);
  assert.equal(
    (markup.match(/data-request=/g) ?? []).length,
    DEFAULT_INPUT.places.length,
  );
});

test("changed authored input emits its physical scene", () => {
  assert.notEqual(
    renderToStaticMarkup(
      createElement(CommunityCoordinationTable, {
        frame: 150,
        input: CHANGED_INPUT,
        accent: "#9fefca",
        id: "test",
      }),
    ),
    "",
  );
});

test("one team lifts its own marker from maximum initial concentration, preserving all request tags", () => {
  fixtures.forEach(({ input }) => {
    const markers = (frame: number) => {
      return [
        ..._render({ frame: frame, input: input }).matchAll(
          /<g data-team="([^"]*)"[^>]*data-x="([^"]*)" data-y="([^"]*)"/g,
        ),
      ];
    };
    const before = markers(24);
    const final = markers(150);
    assert.equal(final.length, input.teams.length);
    _assertOneTeamLiftsItsOwnFinal({ final, input, before });
    const carried = _render({ frame: 70, input: input });
    const marker =
      markers(70)[
        input.teams.findIndex((team) => {
          return team.initialPlaceId !== team.agreedPlaceId;
        })
      ];
    assert.ok(marker);
    _assertCarryingHandTracksTeam({ carried, marker });
    const { agreedPlaceId } = input.teams.find((team) => {
      return team.initialPlaceId !== team.agreedPlaceId;
    })!;
    _assertPointerTapsRequestCard({
      tapping: _render({ frame: 33, input }),
      targetId: agreedPlaceId,
    });
    _assertOneTeamLiftsItsOwnDataRequest(input);
  });
  _assertOneTeamLiftsItsOwnDataUnassignedCaption();
});

function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return [
    input.scenarioCaption,
    input.communityLabel,
    frame >= 105 ? input.planLabels.agreed : input.planLabels.initial,
    ...input.places.flatMap((place) => {
      return [
        place.label,
        place.requestLabel,
        ...(frame >= 105 &&
        input.showUnassignedRequests &&
        !input.teams.some(propEq("agreedPlaceId", place.id))
          ? [input.planLabels.unassigned]
          : []),
      ];
    }),
    ...input.teams.flatMap((team) => {
      return [team.label, team.serviceLabel];
    }),
  ];
}

const EXCLUDED_TEXT_FIELDS: string[] = [
  "id",
  "initialPlaceId",
  "agreedPlaceId",
  "markerStyle",
];

registerStockPresetAssertions({
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: communityCoordinationTableContract,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
});

registerStockTextLayoutAssertions({
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
});

test("minimum empty identifiers and maximum accepted collections stay schema-valid", () => {
  assert.deepEqual(inputSchema.parse(MINIMUM_INPUT), MINIMUM_INPUT);
  assert.deepEqual(inputSchema.parse(DENSE_INPUT), DENSE_INPUT);
});

test("emitted marker shapes occupy the exact agreed places with separate concentrated slots", () => {
  _assertEmittedMarkerShapesOccupyTheDataTeam();
  assert.ok(
    inputSchema.safeParse({
      ...DEFAULT_INPUT,
      teams: DEFAULT_INPUT.teams.map((team) => {
        return {
          ...team,
          serviceLabel: "Advice desk",
        };
      }),
    }).success,
  );
});

/** Checks that the rod's end touches the edge of the marker it carries. */
function _assertCarryingHandTracksTeam({
  carried,
  marker,
}: Readonly<{ carried: string; marker: RegExpMatchArray }>): void {
  const hand = carried.match(/<circle\b[^>]*\bdata-team-hand[^>]*>/);
  assert.ok(hand);
  const [x, y, r] = ["cx", "cy", "r"].map((name) => {
    return SvgAttributes.getNumberFromMarkup({ attributes: hand[0], name });
  });
  // Half of a marker without its outline.
  const gap = Math.max(
    Math.abs(x - Number(marker[2])) - 7,
    Math.abs(y - Number(marker[3])) - 9,
  );
  assert.ok(gap > 0 && gap - r <= 2, `${gap} from the marker's edge`);
}

function _assertOneTeamLiftsItsOwnDataUnassignedCaption(): void {
  assert.doesNotMatch(
    _render({ frame: 150, input: CHANGED_INPUT }),
    /data-unassigned-caption/,
  );
}

/** Checks that the pointer taps the card of the request that is answered. */
function _assertPointerTapsRequestCard({
  tapping,
  targetId,
}: Readonly<{ tapping: string; targetId: string }>): void {
  const [pointer, card] = [
    /<circle\b[^>]*\bdata-community-hand[^>]*>/,
    new RegExp(`<rect data-request-card="${targetId}"[^>]*>`),
  ].map((pattern) => {
    const tag = tapping.match(pattern)?.[0];
    assert.ok(tag);
    return (name: string): number => {
      return SvgAttributes.getNumberFromMarkup({ attributes: tag, name });
    };
  });
  const gap = pointer("cx") - pointer("r") - card("x") - card("width");
  assert.ok(gap >= 0 && gap <= 1, `${gap} from the card's edge`);
  assert.ok(pointer("cy") >= card("y"));
  assert.ok(pointer("cy") <= card("y") + card("height"));
}

function _assertOneTeamLiftsItsOwnFinal({
  final,
  input,
  before,
}: Readonly<{
  final: RegExpMatchArray[];
  input: (typeof fixtures)[number]["input"];
  before: RegExpMatchArray[];
}>): void {
  final.forEach((marker, index) => {
    const team = input.teams[index];
    assert.equal(
      marker[0] === before[index][0],
      team.initialPlaceId === team.agreedPlaceId,
    );
  });
}

function _assertOneTeamLiftsItsOwnDataRequest(
  input: (typeof fixtures)[number]["input"],
): void {
  assert.equal(
    (
      _render({
        frame: 150,
        input: { ...input, showUnassignedRequests: false },
      }).match(/data-request=/g) ?? []
    ).length,
    input.places.length,
  );
}

function _assertEmittedMarkerShapesOccupyTheDataTeam(): void {
  fixtures.forEach(({ input }) => {
    const markup = _render({ frame: 150, input: input });
    const groups = [
      ...markup.matchAll(/<g data-team="[^"]*"[^>]*>(.*?)<\/g>/g),
    ];
    assert.equal(groups.length, input.teams.length);
    groups.forEach((group, index) => {
      const place = input.places.find(
        propEq("id", input.teams[index].agreedPlaceId),
      )!;
      const expectedX = 340 + place.x * 270 + (index % 2 === 0 ? -8.5 : 8.5);
      const expectedY = 160 + place.y * 280 + (index < 2 ? -10.5 : 10.5);
      if (input.markerStyle === "wooden-pieces") {
        const rectangle = group[1].match(/<rect[^>]*>/);
        assert.ok(rectangle);
        assert.equal(
          SvgAttributes.getNumberFromMarkup({
            attributes: rectangle[0],
            name: "x",
          }) + 7,
          expectedX,
        );
        assert.equal(
          SvgAttributes.getNumberFromMarkup({
            attributes: rectangle[0],
            name: "y",
          }) + 9,
          expectedY,
        );
      } else {
        const flag = group[1].match(/d="M([^ ]+) ([^ ]+)/);
        assert.ok(flag);
        assert.equal(Number(flag[1]) + 6, expectedX);
        assert.equal(Number(flag[2]) - 9, expectedY);
      }
    });
  });
}

registerCoordinationReviewAssertions(_render);
