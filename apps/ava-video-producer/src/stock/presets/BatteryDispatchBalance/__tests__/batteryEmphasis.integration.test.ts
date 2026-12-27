/** What happens now is drawn brighter than what is over or still ahead. */
import assert from "node:assert/strict";
import test from "node:test";
import { drawBattery } from "./batteryStage";
import {
  readBatteryFrame,
  type BatteryFrame,
  type LegName,
} from "./readBatteryFrame";

function _read(frame: number): BatteryFrame {
  return readBatteryFrame(drawBattery({ frame }));
}

/** Colors a window's tab is outlined and filled with. */
function _getTabPaint({
  drawn,
  name,
}: Readonly<{ drawn: BatteryFrame; name: string }>): Set<string> {
  return new Set(
    drawn.paint.shapes
      .filter(({ markers }) => {
        return markers["data-window"] === name;
      })
      .flatMap(({ attributes }) => {
        return [attributes.stroke, attributes.fill];
      })
      .filter((color) => {
        return color !== undefined && color !== "none";
      }),
  );
}

/** Color of the bright line of a leg. */
function _getLineColor({
  drawn,
  leg,
}: Readonly<{ drawn: BatteryFrame; leg: LegName }>): string {
  const line = drawn.legInk[leg].find(({ markers }) => {
    return !("data-route-track" in markers);
  });
  assert.ok(line, `${leg} has no bright line`);
  return line.attributes.stroke;
}

test("an active tab has the color of the energy that moves in its window", () => {
  const [charging, dispatching] = [_read(50), _read(100)];
  const chargeColor = _getLineColor({ drawn: charging, leg: "charge" });
  const deliveryColor = _getLineColor({ drawn: dispatching, leg: "delivery" });
  assert.notEqual(chargeColor, deliveryColor);
  assert.deepEqual(
    [..._getTabPaint({ drawn: charging, name: "charge" })],
    [chargeColor],
  );
  assert.deepEqual(
    [..._getTabPaint({ drawn: dispatching, name: "dispatch" })],
    [deliveryColor],
  );
});

test("a tab that is not active has the one quiet color", () => {
  const quiet = [
    _getTabPaint({ drawn: _read(50), name: "dispatch" }),
    _getTabPaint({ drawn: _read(74), name: "charge" }),
    _getTabPaint({ drawn: _read(100), name: "charge" }),
    _getTabPaint({ drawn: _read(150), name: "dispatch" }),
  ].map((paint) => {
    return [...paint];
  });
  assert.equal(quiet[0].length, 1);
  assert.deepEqual(new Set(quiet.flat()).size, 1);
  assert.ok(
    !_getTabPaint({ drawn: _read(50), name: "charge" }).has(quiet[0][0]),
  );
});

test("the button lights on the frame the hand is on it, and stays lit", () => {
  const getLight = (frame: number): number => {
    const [button] =
      drawBattery({ frame }).match(/<circle data-dispatch-button[^>]*>/) ?? [];
    return Number(button?.match(/fill-opacity="([^"]*)"/)?.[1]);
  };
  const dark = getLight(0);
  assert.equal(getLight(81.75), dark);
  assert.ok(getLight(82) > dark);
  assert.equal(getLight(150), getLight(82));
});

test("a route shows quietly once its window opens and not before", () => {
  const getTracks = (frame: number): string[] => {
    return [
      ...drawBattery({ frame }).matchAll(
        /data-route-track="(\w+)" opacity="([^"]*)"/g,
      ),
    ].map(([, leg, opacity]) => {
      assert.ok(Number(opacity) < 1, `${leg} is not quiet at f${frame}`);
      return leg;
    });
  };
  [0, 36, 82].forEach((frame) => {
    assert.deepEqual(getTracks(frame), ["charge", "chargeLoss"], `f${frame}`);
  });
  [83, 150].forEach((frame) => {
    assert.deepEqual(
      getTracks(frame),
      ["charge", "chargeLoss", "delivery", "dischargeLoss"],
      `f${frame}`,
    );
  });
});
