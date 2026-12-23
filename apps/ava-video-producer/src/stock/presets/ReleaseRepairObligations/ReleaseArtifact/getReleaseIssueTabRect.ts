/** Returns the rectangle painted behind a tab's ordinal. */
export function getReleaseIssueTabRect({
  artifactX,
  y,
}: Readonly<{
  artifactX: number;
  y: number;
}>): { x: number; y: number; width: number; height: number } {
  return { x: artifactX - 8, y: y - 12, width: 25, height: 24 };
}
