/** Rounds durations and reserve readings to the same displayed tenth. */
export function formatScheduleValue(value: number): string {
  return Number(value.toFixed(1)).toString();
}
