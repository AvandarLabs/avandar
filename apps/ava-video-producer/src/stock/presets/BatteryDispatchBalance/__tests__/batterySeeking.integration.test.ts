/** A mounted cycle shows the frame it is asked for, whatever came before. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { mountReportInDom } from "../../ReportPageBind/__tests__/mountReportInDom";
import {
  drawBattery,
  INPUT_NAMES,
  makeBatteryElement,
  THEME_NAMES,
  THEME_SOURCES,
} from "./batteryStage";

/** Forward, backward and scattered seeks across every cue. */
const SEEKS = [
  0, 20, 36, 43.5, 64, 65, 74, 80, 82, 83, 91.25, 112, 113, 150, 167, 112, 96,
  82, 70, 50, 36, 12, 130, 45, 100, 60, 150, 83, 179,
];

test("one mounted cycle seeks to the same picture as a fresh drawing", async (context) => {
  const stage = mountReportInDom(context);
  const visits = (
    [
      ["classic", "default"],
      ["classic", "prior-only-vertical"],
      ["slow-tempo", "changed"],
      ["wildest-lines", "changed-vertical"],
    ] as const
  ).flatMap(([themeName, inputName]) => {
    return SEEKS.map((frame) => {
      return { themeName, inputName, frame };
    });
  });
  await visits.reduce(async (previous, visit) => {
    await previous;
    const element = makeBatteryElement(visit);
    assert.equal(
      await stage.draw(element),
      await stage.drawFresh(element),
      `${visit.inputName} f${visit.frame} under ${visit.themeName}`,
    );
  }, Promise.resolve());
});

test("the picture is the same from the written account to the loop fade", () => {
  INPUT_NAMES.forEach((inputName) => {
    const settled = drawBattery({ frame: 113, inputName });
    assert.notEqual(settled, drawBattery({ frame: 112, inputName }));
    [113.5, 114, 120, 139.5, 150, 160, 167].forEach((frame) => {
      assert.equal(
        drawBattery({ frame, inputName }),
        settled,
        `${inputName} f${frame}`,
      );
    });
  });
});

test("every theme holds its account still for 12 frames before it fades", () => {
  THEME_NAMES.forEach((themeName) => {
    const { loopFade } = makeResolvedVideoThemeFromSource(
      THEME_SOURCES[themeName],
    ).semantic.motion;
    const fade = 180 - loopFade.graphic;
    const settled = drawBattery({ frame: fade - 1, themeName });
    [fade - 12, fade - 6.5].forEach((frame) => {
      assert.equal(
        drawBattery({ frame, themeName }),
        settled,
        `${themeName} f${frame}`,
      );
    });
  });
});
