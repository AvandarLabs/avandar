import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { inputSchema } from "../../VaccinationSessionBalance.schema";
import { SessionRouteAssertions } from "./SessionRouteAssertions";
import { sessionRouteInputs } from "./sessionRouteInputs";
import { TOTAL_SWEEP } from "./VaccinationSessionBalanceTestState";

test("the 45 px equation leaves room for the entire 36-character CJK caption", () => {
  const session = sessionRouteInputs["one-recipient-12"];
  const caption = "界".repeat(36);
  const labels = SessionRouteAssertions.assertTextApart({
    name: "45 px figures and 2.4 data line height",
    themeId: "figures-45-line-height-2.4",
    input: inputSchema.parse({
      ...session,
      copy: { ...session.copy, unit: caption },
    }),
  });
  assert.equal(
    labels.filter(propEq("ariaLabel", caption)).map(prop("text")).join(""),
    caption,
  );
});

test("settled totals fit the canvas across figure sizes and caption line heights", () => {
  const session = sessionRouteInputs["one-recipient-12"];
  const mixed = ["界".repeat(13), "界".repeat(13), "界".repeat(14)].join(" ");
  ["W".repeat(42), "界".repeat(42), mixed].forEach((caption) => {
    const input = inputSchema.parse({
      ...session,
      copy: { ...session.copy, unit: caption, people: caption },
    });
    TOTAL_SWEEP.sizes.forEach((size) => {
      TOTAL_SWEEP.lineHeights.forEach((lineHeight) => {
        const name = `${caption} at ${size} px and line height ${lineHeight}`;
        const themeId = `figures-${size}-line-height-${lineHeight}`;
        const labels = SessionRouteAssertions.assertTextApart({
          name,
          themeId,
          input,
        });
        const lines = labels.filter(propEq("ariaLabel", caption));
        assert.equal(new Set(lines.map(prop("textElementId"))).size, 2, name);
        assert.equal(
          lines.map(prop("text")).join("").replace(/\s/gu, ""),
          caption.repeat(2).replace(/\s/gu, ""),
          name,
        );
      });
    });
  });
});
