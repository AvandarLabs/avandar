import { clusterStage } from "./clusterStage";
import type { Input } from "../ClusterEpicurveLink.schema";

/** The lines of a text, whose letters may each be painted on their own. */
function _getLines(spans: string): string[] {
  const letters = [
    ...spans.matchAll(/<tspan[^>]* (d?y="[^"]*")[^>]*>([^<]*)<\/tspan>/g),
  ];
  return letters
    .reduce<Array<{ y: string; line: string }>>((lines, [, y, letter]) => {
      const last = lines[lines.length - 1];
      return last && last.y === y && y.startsWith("y")
        ? [...lines.slice(0, -1), { y, line: last.line + letter }]
        : [...lines, { y, line: letter }];
    }, [])
    .map(({ line }) => {
      return line.trim();
    });
}

/** The lines of all texts of the settled frame that stand on lines. */
export function getNameLines(
  shot: Readonly<{ input: Input; themeName: string }>,
): string[] {
  return [
    ...clusterStage
      .draw({ ...shot, frame: 150 })
      .matchAll(/<text[^>]*>(<tspan.*?)<\/text>/g),
  ].flatMap(([, spans]) => {
    return _getLines(spans);
  });
}
