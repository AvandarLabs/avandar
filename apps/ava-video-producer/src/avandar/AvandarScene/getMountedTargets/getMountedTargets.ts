/** Controls the product replaces on the frame after they are clicked. */
const REMOVED_BY_CLICK: ReadonlySet<string> = new Set([
  "explorer-edit-query",
  "explorer-run-query",
]);

/**
 * The pointer targets still on screen on a product frame. The pointer takes
 * its shape from these, so it stops offering a click where a control was.
 */
export function getMountedTargets<
  Beat extends Readonly<{ frame: number; target: string }>,
>({
  beats,
  frame,
}: Readonly<{ beats: readonly Beat[]; frame: number }>): Beat[] {
  return beats.filter((beat) => {
    return frame <= beat.frame || !REMOVED_BY_CLICK.has(beat.target);
  });
}
