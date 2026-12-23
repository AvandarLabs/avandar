/** Every step waits for its cause, on whole frames and between them. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getReportLayoutFromInput } from "../reportScene/getReportLayoutFromInput";
import {
  getReportSceneFromLayout,
  type ReportScene,
} from "../reportScene/getReportSceneFromLayout";
import { getReportScheduleFromMotion } from "../reportScene/getReportScheduleFromMotion";
import {
  canDraw,
  getFrames,
  getThemeParts,
  INPUTS,
  THEME_NAMES,
} from "./reportStage";
import type { ReportLayout } from "../reportScene/getReportLayoutFromInput";

const HOLD_FRAMES = 12;
const LOOP_FRAMES = 180;

type Sweep = {
  layout: ReportLayout;
  scenes: Array<ReportScene & { frame: number }>;
  lastFullFrame: number;
};

/** The whole clip at quarter frames, without drawing it. */
function _getSweep({
  inputName,
  themeName,
}: Readonly<{ inputName: string; themeName: string }>): Sweep {
  const { motion, role } = getThemeParts(themeName);
  const input = INPUTS[inputName];
  const layout = getReportLayoutFromInput({ input, role });
  const schedule = getReportScheduleFromMotion({
    motion,
    numPages: input.sections.length,
  });
  return {
    layout,
    lastFullFrame: LOOP_FRAMES - 1 - motion.loopFade.graphic,
    scenes: getFrames({ from: 0, to: 179, step: 0.25 }).map((frame) => {
      return {
        frame,
        ...getReportSceneFromLayout({ frame, layout, schedule, motion }),
      };
    }),
  };
}

/** One sweep per input the theme can draw. */
function _getSweeps(themeName: string): Array<Sweep & { inputName: string }> {
  return Object.keys(INPUTS)
    .filter((inputName) => {
      return canDraw({ themeName, inputName });
    })
    .map((inputName) => {
      return { inputName, ..._getSweep({ inputName, themeName }) };
    });
}

function _isAtRest(values: readonly number[]): boolean {
  return values.every((value) => {
    return value === 0;
  });
}

function _isFinished(values: readonly number[]): boolean {
  return values.every((value) => {
    return value === 1;
  });
}

/** Asserts that no effect of one frame shows before its cause is finished. */
function _assertOrder({
  scene,
  layout,
  context,
}: Readonly<{
  scene: ReportScene;
  layout: ReportLayout;
  context: string;
}>): void {
  const { pages, header, trayOpacity, groupY, contactOpacity } = scene;
  const bindings = pages.map(prop("binding"));
  if (!_isAtRest(pages.map(prop("opacity")))) {
    assert.equal(header.opacity, 1, `${context}: excerpt before the header`);
  }
  if (!_isAtRest(bindings)) {
    assert.ok(
      _isFinished(pages.map(prop("opacity"))),
      `${context}: a page binds before every excerpt is down`,
    );
  }
  pages.forEach(({ binding, numberOpacity, y }, index) => {
    const pageBelow = pages[index + 1];
    if (numberOpacity > 0) {
      assert.equal(binding, 1, `${context}: number before its page binds`);
    }
    if (pageBelow) {
      assert.ok(pageBelow.binding <= binding, `${context}: page order`);
      const pitch =
        layout.pages[index + 1].bound.y - layout.pages[index].bound.y;
      assert.ok(pageBelow.y - y >= pitch - 1e-9, `${context}: pages collide`);
    }
  });
  if (trayOpacity > 0) {
    assert.ok(
      _isFinished([...bindings, ...pages.map(prop("numberOpacity"))]),
      `${context}: tray before the report is bound`,
    );
  }
  if (groupY > 0) {
    assert.equal(trayOpacity, 1, `${context}: drop before the tray is there`);
  }
  if (contactOpacity > 0) {
    assert.equal(groupY, layout.travel, `${context}: contact before landing`);
  }
}

THEME_NAMES.forEach((themeName) => {
  test(`each step waits for the one before it under ${themeName}`, () => {
    _getSweeps(themeName).forEach(({ inputName, scenes, layout }) => {
      scenes.forEach((scene) => {
        _assertOrder({
          scene,
          layout,
          context: `${inputName} f${scene.frame}`,
        });
      });
      assert.ok(
        scenes.some(({ contactOpacity }) => {
          return contactOpacity > 0;
        }),
        `${inputName}: the contact edge never lights`,
      );
    });
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`nothing moves back and the drop is 24 units or more under ${themeName}`, () => {
    _getSweeps(themeName).forEach(({ inputName, scenes, layout }) => {
      scenes.slice(1).forEach((scene, index) => {
        const before = scenes[index];
        const context = `${inputName} f${scene.frame}`;
        assert.ok(scene.groupY >= before.groupY, `${context}: report rose`);
        assert.ok(scene.trayOpacity >= before.trayOpacity, context);
        scene.pages.forEach((page, pageIndex) => {
          const previous = before.pages[pageIndex];
          assert.ok(page.binding >= previous.binding, `${context}: unbound`);
          assert.ok(page.opacity >= previous.opacity, context);
        });
      });
      const last = scenes[scenes.length - 1];
      assert.equal(last.groupY, layout.travel, inputName);
      assert.ok(layout.travel >= 24, `${inputName}: drops ${layout.travel}`);
    });
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`the landed report rests 12 frames before the loop fade under ${themeName}`, () => {
    _getSweeps(themeName).forEach(
      ({ inputName, scenes, lastFullFrame, layout }) => {
        const held = scenes.filter(({ frame }) => {
          return frame >= lastFullFrame - HOLD_FRAMES;
        });
        const [{ frame: _, ...rest }] = held;
        assert.equal(rest.groupY, layout.travel, inputName);
        assert.equal(rest.contactOpacity, 0, inputName);
        held.forEach(({ frame, ...scene }) => {
          assert.deepEqual(scene, rest, `${inputName} f${frame}`);
        });
      },
    );
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`the tray and every page stay on the canvas under ${themeName}`, () => {
    _getSweeps(themeName).forEach(({ inputName, scenes, layout }) => {
      assert.ok(
        layout.header.y >= 6,
        `${inputName}: header ${layout.header.y}`,
      );
      assert.ok(
        layout.tray.bottom <= 594,
        `${inputName}: tray ${layout.tray.bottom}`,
      );
      scenes.forEach(({ frame, pages, groupY }) => {
        const lowest = Math.max(...pages.map(prop("y")));
        const bottom = lowest - 8 + layout.pageHeight + groupY;
        assert.ok(bottom <= 594, `${inputName} f${frame}: page ${bottom}`);
      });
    });
  });
});

test("a faster tempo shortens each step but keeps its first frame", () => {
  _getSweeps("fast-tempo").forEach(({ inputName, scenes }) => {
    const findFirst = (isShown: (scene: ReportScene) => boolean) => {
      return scenes.find(isShown)?.frame;
    };
    const cues = {
      header: findFirst(({ header }) => {
        return header.opacity > 0;
      }),
      excerpt: findFirst(({ pages: [first] }) => {
        return first.opacity > 0;
      }),
      bind: findFirst(({ pages: [first] }) => {
        return first.binding > 0;
      }),
      tray: findFirst(({ trayOpacity }) => {
        return trayOpacity > 0;
      }),
      drop: findFirst(({ groupY }) => {
        return groupY > 0;
      }),
    };
    assert.deepEqual(
      cues,
      { header: 11.25, excerpt: 21.25, bind: 42.25, tray: 80.25, drop: 90.25 },
      inputName,
    );
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`the report arrives on the frame it touches down under ${themeName}`, () => {
    const { motion } = getThemeParts(themeName);
    _getSweeps(themeName).forEach(({ scenes, layout, inputName }) => {
      const arrival = scenes.find(({ groupY }) => {
        return groupY === layout.travel;
      });
      const contact = scenes.find(({ contactOpacity }) => {
        return contactOpacity > 0;
      });
      assert.equal(arrival?.frame, contact?.frame, inputName);
      if (motion.tempo === 1) {
        const longest = motion.loopFade.graphic <= 30;
        assert.ok(longest && contact?.frame === 132, `${inputName}: f132`);
      }
    });
  });

  test(`each page docks on the last frame of its move under ${themeName}`, () => {
    const { motion } = getThemeParts(themeName);
    _getSweeps(themeName).forEach(({ scenes, inputName }) => {
      const numPages = scenes[0].pages.length;
      const { binds } = getReportScheduleFromMotion({ motion, numPages });
      binds.forEach(({ to }, index) => {
        scenes.forEach(({ frame, pages }) => {
          assert.equal(
            pages[index].binding === 1,
            frame >= to,
            `${inputName} f${frame}: page ${index + 1} docks at f${to}`,
          );
        });
      });
    });
  });
});

test("pages bind together, overlapped or one by one, as the stagger asks", () => {
  const getStarts = (themeName: string) => {
    return getReportScheduleFromMotion({
      motion: getThemeParts(themeName).motion,
      numPages: 3,
    }).binds;
  };
  const together = getStarts("together-stagger");
  assert.deepEqual(together, [
    { from: 42, to: 73 },
    { from: 42, to: 73 },
    { from: 42, to: 73 },
  ]);
  const waits = ["classic", "loose-stagger", "wide-stagger"].map((name) => {
    const [first, second, last] = getStarts(name);
    assert.equal(first.from, 42, name);
    assert.equal(last.to, 73, name);
    return (second.from - first.from) / (first.to - first.from);
  });
  [0.5, 1, 1.5].forEach((wait, index) => {
    assert.ok(Math.abs(waits[index] - wait) < 1e-9, `waits ${waits[index]}`);
  });
});
