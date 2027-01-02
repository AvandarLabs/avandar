/**
 * A copy of `items` with the item at `fromIndex` moved to `toIndex`. Returns
 * an unchanged copy when either position is out of range.
 */
export function moveListItem<Item>(options: {
  items: readonly Item[];
  fromIndex: number;
  toIndex: number;
}): Item[] {
  const { items, fromIndex, toIndex } = options;
  const isInRange = (index: number): boolean => {
    return index >= 0 && index < items.length;
  };
  if (!isInRange(fromIndex) || !isInRange(toIndex)) {
    return [...items];
  }
  const movedItems = items.filter((_item, index) => {
    return index !== fromIndex;
  });
  movedItems.splice(toIndex, 0, items[fromIndex] as Item);
  return movedItems;
}
