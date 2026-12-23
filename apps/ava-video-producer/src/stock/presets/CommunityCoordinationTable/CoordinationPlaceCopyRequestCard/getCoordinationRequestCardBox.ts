/** The rectangle a request card occupies, in graphic coordinates. */
type CoordinationRequestCardBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** The rectangle drawn around the request copy. */
export function getCoordinationRequestCardBox(
  index: number,
): CoordinationRequestCardBox {
  return { x: 36, y: 158 + 108 * index, width: 284, height: 54 };
}
