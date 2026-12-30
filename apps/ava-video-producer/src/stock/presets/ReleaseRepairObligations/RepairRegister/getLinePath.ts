import { PORT_RADIUS, type Point } from "../releaseLayout.constants";

/**
 * The line from a mark on the page out to its own lane and down to the top of
 * its port, as far as it has been traced.
 */
export function getLinePath({
  source,
  port,
  progress,
}: Readonly<{ source: Point; port: Point; progress: number }>): string {
  const across = source.x - port.x;
  const down = port.y - PORT_RADIUS - source.y;
  const traced = progress * (across + down);
  const start = `M${source.x} ${source.y}`;
  return traced <= across
    ? `${start} H${source.x - traced}`
    : `${start} H${port.x} V${source.y + traced - across}`;
}
