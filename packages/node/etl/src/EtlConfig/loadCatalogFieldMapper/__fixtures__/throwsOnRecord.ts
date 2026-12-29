/** Test fixture: always throws, as a broken mapper script would. */
export function throwsOnRecord(): never {
  throw new Error("fixture script failure");
}
