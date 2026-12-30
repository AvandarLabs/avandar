type Bar = { left: number; right: number; width: number; y: number };

/** The bars of a frame that carry a `data-*` name, in their order. */
export function getBarsFromMarkup({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): Bar[] {
  return [...markup.matchAll(new RegExp(`<rect ${name}=[^>]*>`, "g"))].map(
    ([rect]) => {
      const [x, y, width] = ["x", "y", "width"].map((attribute) => {
        return Number(rect.match(new RegExp(` ${attribute}="([^"]*)"`))![1]);
      });
      return { left: x, right: x + width, width, y };
    },
  );
}

/** The part of a frame that belongs to one shelf. */
export function getShelfFromMarkup({
  markup,
  groupId,
}: Readonly<{ markup: string; groupId: string }>): string {
  const start = markup.indexOf(`<g data-group-id="${groupId}"`);
  const shelf = markup.slice(start);
  // The shelf ends where as many groups were closed as opened.
  const { end } = [...shelf.matchAll(/<(\/?)g\b[^>]*>/g)].reduce<{
    depth: number;
    end: number | undefined;
  }>(
    ({ depth, end: found }, { 0: tag, 1: slash, index }) => {
      const openAfter = depth + (slash ? -1 : 1);
      const isEnd = found === undefined && openAfter === 0;
      return { depth: openAfter, end: isEnd ? index + tag.length : found };
    },
    { depth: 0, end: undefined },
  );
  return shelf.slice(0, end);
}
