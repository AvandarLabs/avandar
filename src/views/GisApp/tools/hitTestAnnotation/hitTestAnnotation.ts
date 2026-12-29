import { match } from "ts-pattern";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";

type Point = { x: number; y: number };
type Vertex = readonly [number, number];

type Options = {
  feature: AvaMapConfig.AnnotationFeature;
  eraser: Point;
  radiusPx: number;
  project: (vertex: Vertex) => Point;
};

function _distance({ from, to }: { from: Point; to: Point }): number {
  const dx = from.x - to.x;
  const dy = from.y - to.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function _distanceToSegment({
  point,
  start,
  end,
}: {
  point: Point;
  start: Point;
  end: Point;
}): number {
  const spanX = end.x - start.x;
  const spanY = end.y - start.y;
  const lengthSq = spanX * spanX + spanY * spanY;
  if (lengthSq === 0) {
    return _distance({ from: point, to: start });
  }
  const t = Math.min(
    1,
    Math.max(
      0,
      ((point.x - start.x) * spanX + (point.y - start.y) * spanY) / lengthSq,
    ),
  );
  return _distance({
    from: point,
    to: { x: start.x + spanX * t, y: start.y + spanY * t },
  });
}

function _hitsPolyline(
  options: Options & { coordinates: readonly Vertex[] },
): boolean {
  const { coordinates } = options;
  return coordinates.some((vertex, index) => {
    const nextVertex = coordinates[index + 1];
    if (!nextVertex) {
      return false;
    }
    return (
      _distanceToSegment({
        point: options.eraser,
        start: options.project(vertex),
        end: options.project(nextVertex),
      }) <= options.radiusPx
    );
  });
}

function _hitsText(
  options: Options & {
    feature: Extract<AvaMapConfig.AnnotationFeature, { kind: "text" }>;
  },
): boolean {
  const { feature } = options;
  const anchor = options.project(feature.geometry.coordinates);
  return (
    _distance({ from: options.eraser, to: anchor }) <=
    options.radiusPx + feature.sizePx / 2
  );
}

function _hitsArea(
  options: Options & {
    feature: Extract<AvaMapConfig.AnnotationFeature, { kind: "area" }>;
  },
): boolean {
  const ring = options.feature.geometry.coordinates[0];
  if (!ring) {
    return false;
  }
  return _hitsPolyline({ ...options, coordinates: ring });
}

/** Whether a screen-space eraser dab touches an annotation. */
export function hitTestAnnotation(options: Options): boolean {
  return match(options.feature)
    .with({ kind: "text" }, (feature) => {
      return _hitsText({ ...options, feature });
    })
    .with({ kind: "arrow" }, { kind: "freehand" }, (feature) => {
      return _hitsPolyline({
        ...options,
        coordinates: feature.geometry.coordinates,
      });
    })
    .with({ kind: "area" }, (feature) => {
      return _hitsArea({ ...options, feature });
    })
    .exhaustive();
}
