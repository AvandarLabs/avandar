/** Builds the capital letter that keys a place, `A` for the first. */
export function buildPlaceKeyLetter(placeIndex: number): string {
  return String.fromCharCode(65 + placeIndex);
}
