type Point = { x: number; y: number };
type Vertex = readonly [number, number];

function _isInside({
  point,
  center,
  radiusPx,
}: {
  point: Point;
  center: Point;
  radiusPx: number;
}): boolean {
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return dx * dx + dy * dy <= radiusPx * radiusPx;
}

function _samePoint({
  first,
  second,
}: {
  first: Point;
  second: Point;
}): boolean {
  return (
    Math.abs(first.x - second.x) < 1e-6 && Math.abs(first.y - second.y) < 1e-6
  );
}

function _lerp({
  from,
  to,
  fraction,
}: {
  from: Point;
  to: Point;
  fraction: number;
}): Point {
  return {
    x: from.x + (to.x - from.x) * fraction,
    y: from.y + (to.y - from.y) * fraction,
  };
}

/** Parameter t in [0, 1] where segment AB meets the brush circle. */
function _segmentCircleHits({
  start,
  end,
  center,
  radiusPx,
}: {
  start: Point;
  end: Point;
  center: Point;
  radiusPx: number;
}): number[] {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const fx = start.x - center.x;
  const fy = start.y - center.y;
  const quadA = dx * dx + dy * dy;
  if (quadA === 0) {
    return [];
  }
  const quadB = 2 * (fx * dx + fy * dy);
  const quadC = fx * fx + fy * fy - radiusPx * radiusPx;
  const disc = quadB * quadB - 4 * quadA * quadC;
  if (disc < 0) {
    return [];
  }
  const root = Math.sqrt(disc);
  return [(-quadB - root) / (2 * quadA), (-quadB + root) / (2 * quadA)]
    .filter((t) => {
      return t >= 0 && t <= 1;
    })
    .sort((left, right) => {
      return left - right;
    });
}

function _keptSegmentPieces({
  start,
  end,
  eraser,
  radiusPx,
}: {
  start: Point;
  end: Point;
  eraser: Point;
  radiusPx: number;
}): Array<[Point, Point]> {
  const startIn = _isInside({ point: start, center: eraser, radiusPx });
  const endIn = _isInside({ point: end, center: eraser, radiusPx });
  const hits = _segmentCircleHits({ start, end, center: eraser, radiusPx });
  const lerpAt = (fraction: number): Point => {
    return _lerp({ from: start, to: end, fraction });
  };
  if (startIn && endIn) {
    return [];
  }
  if (!startIn && !endIn) {
    const firstHit = hits[0];
    const secondHit = hits[1];
    if (firstHit === undefined || secondHit === undefined) {
      return [[start, end]];
    }
    return [
      [start, lerpAt(firstHit)],
      [lerpAt(secondHit), end],
    ];
  }
  const hitT = hits[0];
  if (hitT === undefined) {
    return startIn ? [] : [[start, end]];
  }
  const hit = lerpAt(hitT);
  return startIn ? [[hit, end]] : [[start, hit]];
}

function _appendKeptSegment({
  pieces,
  start,
  end,
}: {
  pieces: Point[][];
  start: Point;
  end: Point;
}): void {
  if (_samePoint({ first: start, second: end })) {
    return;
  }
  const lastPiece = pieces[pieces.length - 1];
  const lastPoint = lastPiece?.[lastPiece.length - 1];
  if (
    lastPiece &&
    lastPoint &&
    _samePoint({ first: lastPoint, second: start })
  ) {
    lastPiece.push(end);
    return;
  }
  pieces.push([start, end]);
}

type Options = {
  coordinates: readonly Vertex[];
  eraser: Point;
  radiusPx: number;
  project: (vertex: Vertex) => Point;
  unproject: (point: Point) => [number, number];
};

/** Remaining freehand polylines after a screen-space eraser dab. */
export function clipFreehandByEraser(
  options: Options,
): Array<Array<[number, number]>> {
  const { coordinates, eraser, radiusPx, project, unproject } = options;
  const screenPieces: Point[][] = [];
  coordinates.forEach((vertex, index) => {
    const nextVertex = coordinates[index + 1];
    if (!nextVertex) {
      return;
    }
    _keptSegmentPieces({
      start: project(vertex),
      end: project(nextVertex),
      eraser,
      radiusPx,
    }).forEach(([pieceStart, pieceEnd]) => {
      _appendKeptSegment({
        pieces: screenPieces,
        start: pieceStart,
        end: pieceEnd,
      });
    });
  });
  return screenPieces
    .filter((piece) => {
      return piece.length >= 2;
    })
    .map((piece) => {
      return piece.map(unproject);
    });
}
