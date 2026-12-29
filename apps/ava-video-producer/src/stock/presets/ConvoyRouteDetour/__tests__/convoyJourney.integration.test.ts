import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  CONVOY_INPUTS,
  convoyStage,
  getAlternateOpacity,
  getGatePath,
  getVehicleBodyFromMarkup,
  getVehicleFromMarkup,
  PAINT_THEMES,
  TIMING_THEMES,
} from "./convoyStage";
import type { Input } from "../ConvoyRouteDetour.schema";

const { draw } = convoyStage;

type Point = { x: number; y: number };

function _getPlaces(input: Input) {
  const [blocked, detour] = (["blocked", "detour"] as const).map((role) => {
    return input.routes.find(propEq("role", role))!.points.map(({ x, y }) => {
      return { x: 80 + x * 800, y: 180 + y * 280 };
    });
  });
  return { depot: blocked[0], junction: blocked[1], blocked, detour };
}

function _getDistance([first, second]: readonly [Point, Point]): number {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function _getJourney({
  input,
  themeName,
}: Readonly<{ input: Input; themeName?: string }>) {
  return Array.from({ length: 180 }, (_, frame) => {
    const markup = draw({ frame, input, themeName });
    return { frame, markup, ...getVehicleFromMarkup(markup) };
  });
}

test("the truck stops, decides at the junction and arrives on its cues", () => {
  const { depot, junction, detour } = _getPlaces(CONVOY_INPUTS.default);
  const journey = _getJourney({ input: CONVOY_INPUTS.default });
  assert.ok(_getDistance([journey[28], depot]) < 1e-6);
  assert.ok(_getDistance([journey[29], depot]) > 0);
  assert.ok(_getDistance([journey[53], journey[54]]) > 0);
  journey.slice(54, 68).forEach((sample) => {
    assert.equal(_getDistance([sample, journey[54]]), 0, `f${sample.frame}`);
  });
  assert.ok(journey[54].x < junction.x);
  assert.ok(_getDistance([journey[68], journey[54]]) > 0);
  assert.ok(_getDistance([journey[84], junction]) > 0);
  assert.ok(_getDistance([journey[85], junction]) < 1e-6);
  assert.ok(_getDistance([journey[86], junction]) > 0);
  const reception = detour[detour.length - 1];
  assert.ok(_getDistance([journey[127], reception]) > 0);
  journey.slice(128).forEach((sample) => {
    assert.ok(_getDistance([sample, reception]) < 1e-6, `f${sample.frame}`);
    assert.equal(sample.phase, "parked");
  });
  assert.notEqual(journey[127].phase, "parked");
});

test("the legs keep their order and leave a pause under any theme", () => {
  TIMING_THEMES.forEach((themeName) => {
    const input = CONVOY_INPUTS.default;
    const { junction, detour } = _getPlaces(input);
    const journey = _getJourney({ input, themeName });
    const stops = journey.filter((sample, index) => {
      return index > 0 && _getDistance([sample, journey[index - 1]]) === 0;
    });
    const isStill = (frame: number) => {
      return stops.some(propEq("frame", frame));
    };
    [63, 64, 65, 66, 67].forEach((frame) => {
      assert.ok(isStill(frame), `${themeName} f${frame}: a safe stop`);
    });
    assert.ok(!isStill(68), `${themeName}: leaves the stop on f68`);
    const contact = journey.findIndex((sample) => {
      return _getDistance([sample, junction]) < 1e-6;
    });
    assert.ok(contact > 68 && contact <= 90, `${themeName}: ${contact}`);
    const arrival = journey.findIndex((sample) => {
      return _getDistance([sample, detour[detour.length - 1]]) < 1e-6;
    });
    assert.ok(arrival > contact && arrival <= 138, `${themeName}: ${arrival}`);
    // Every step leads right in the default, whatever the curve does.
    journey.slice(1).forEach((sample, index) => {
      assert.ok(sample.x >= journey[index].x, `${themeName} f${sample.frame}`);
    });
  });
});

test("the alternate stays subordinate until the truck reaches the junction", () => {
  [CONVOY_INPUTS.default, CONVOY_INPUTS.crossing].forEach((input) => {
    TIMING_THEMES.forEach((themeName) => {
      const { junction } = _getPlaces(input);
      const journey = _getJourney({ input, themeName });
      const active = getAlternateOpacity(journey[150].markup);
      const contact = journey.findIndex((sample) => {
        return sample.frame >= 68 && _getDistance([sample, junction]) < 1e-6;
      });
      journey.forEach(({ frame, markup }) => {
        const share = getAlternateOpacity(markup) / active;
        if (frame < contact) {
          assert.ok(share <= 0.35, `${themeName} f${frame}: ${share}`);
        }
        if (frame >= 28 && frame < contact) {
          assert.ok(share > 0.15, `${themeName} f${frame}: to be seen`);
        }
      });
      assert.ok(
        getAlternateOpacity(journey[contact].markup) / active > 0.35,
        `${themeName} f${contact}: active on contact`,
      );
    });
  });
});

test("no theme draws the alternate at over 35 percent before contact", () => {
  PAINT_THEMES.forEach((themeName) => {
    [28, 54, 84, 84.75].forEach((frame) => {
      const markup = draw({ frame, input: CONVOY_INPUTS.default, themeName });
      const share = getAlternateOpacity(markup);
      assert.ok(share > 0 && share <= 0.35, `${themeName} f${frame}: ${share}`);
    });
  });
});

test("the alternate is still quiet a quarter frame before the junction", () => {
  const input = CONVOY_INPUTS.default;
  const { junction } = _getPlaces(input);
  TIMING_THEMES.forEach((themeName) => {
    const read = (frame: number) => {
      const markup = draw({ frame, input, themeName });
      const vehicle = getVehicleFromMarkup(markup);
      return {
        share: getAlternateOpacity(markup),
        distance: _getDistance([vehicle, junction]),
      };
    };
    const contact = Array.from({ length: 24 }, (_, index) => {
      return 68 + index;
    }).find((frame) => {
      return read(frame).distance < 1e-6;
    });
    assert.ok(contact, themeName);
    const quiet = read(60).share;
    [0.25, 0.5, 0.75, 1].forEach((early) => {
      const { share } = read(contact - early);
      assert.equal(share, quiet, `${themeName} f${contact - early}`);
    });
    assert.ok(read(contact).share > quiet, `${themeName} f${contact}`);
  });
});

test("nothing shows before its cue at any quarter frame in any theme", () => {
  TIMING_THEMES.forEach((themeName) => {
    [11, 11.25, 11.5, 11.75].forEach((frame) => {
      const markup = draw({ frame, input: CONVOY_INPUTS.default, themeName });
      assert.match(markup, /^<svg><g opacity="0">/, `${themeName} f${frame}`);
    });
  });
});

test("the gate opens over the last tenth of the way and not before", () => {
  const { input, themeNames } = {
    input: CONVOY_INPUTS.default,
    themeNames: TIMING_THEMES,
  };
  const { detour } = _getPlaces(input);
  const way = detour.slice(1);
  const lengths = way.slice(1).map((point, index) => {
    return _getDistance([point, way[index]]);
  });
  const lastLeg = lengths[lengths.length - 1];
  const total = lengths.reduce((sum, length) => {
    return sum + length;
  }, 0);
  // The last tenth lies on the last leg.
  assert.ok(lastLeg > total / 10);
  themeNames.forEach((themeName) => {
    const journey = _getJourney({ input, themeName });
    const closed = getGatePath(journey[20].markup);
    journey.forEach(({ frame, markup, x, y }) => {
      const left = _getDistance([{ x, y }, way[way.length - 1]]);
      const isNear = left < total / 10 - 1e-6;
      assert.equal(
        getGatePath(markup) !== closed,
        isNear,
        `${themeName} f${frame}: ${left} left`,
      );
    });
  });
});

test("nothing turns or opens on a way without any length", () => {
  const journey = _getJourney({ input: CONVOY_INPUTS.stationary });
  const [first] = journey;
  journey.forEach(({ frame, markup, x, y }) => {
    assert.deepEqual([x, y], [first.x, first.y], `f${frame}`);
    assert.deepEqual(
      getVehicleBodyFromMarkup(markup),
      getVehicleBodyFromMarkup(first.markup),
    );
    assert.equal(getGatePath(markup), getGatePath(first.markup));
  });
});

test("the vehicle turns little by little and never lies on its back", () => {
  Object.entries(CONVOY_INPUTS).forEach(([name, input]) => {
    const journey = _getJourney({ input: { ...input, vehicle: "truck" } });
    const floors = journey.map(({ markup }) => {
      // The corners of the box: front of the floor, back of it, back of roof.
      const body = getVehicleBodyFromMarkup(markup);
      return { front: body[5], back: body[6], roof: body[0] };
    });
    floors.forEach(({ back, roof }, frame) => {
      assert.ok(back[1] > roof[1], `${name} f${frame}: wheels down`);
    });
    if (name === "default" || name === "mirrored") {
      const angles = floors.map(({ front, back }) => {
        return Math.atan2(front[1] - back[1], Math.abs(front[0] - back[0]));
      });
      angles.slice(1).forEach((angle, index) => {
        const step = Math.abs(angle - angles[index]);
        assert.ok(step <= Math.PI / 5, `${name} f${index + 1}: ${step}`);
      });
      const side = name === "default" ? 1 : -1;
      floors.forEach(({ front, back }, frame) => {
        assert.ok((front[0] - back[0]) * side > 0, `${name} f${frame}: ahead`);
      });
      // Still while it stands, level once it is parked.
      assert.deepEqual(floors[54], floors[67]);
      assert.ok(Math.abs(angles[150]) < 1e-9, `${name}: parked level`);
    }
  });
});

test("a truck past the junction backs up without turning round", () => {
  const input = CONVOY_INPUTS.returning;
  const journey = _getJourney({ input });
  const { junction } = _getPlaces(input);
  assert.ok(journey[60].x > junction.x);
  assert.ok(_getDistance([journey[85], junction]) < 1e-6);
  journey.slice(54, 86).forEach(({ frame, markup }) => {
    const body = getVehicleBodyFromMarkup(markup);
    assert.ok(body[5][0] > body[6][0], `f${frame}: still faces the closure`);
  });
});
