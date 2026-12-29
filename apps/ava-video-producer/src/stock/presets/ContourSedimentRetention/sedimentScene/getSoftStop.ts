/**
 * A value that follows `value` and then slows down into `limit` instead of
 * hitting it: it falls behind from `limit - ease` and arrives when `value`
 * reaches `limit + ease`. Used for the deposit that comes to rest against the
 * treatment and for the treatment that comes to rest over its place.
 */
export function getSoftStop({
  value,
  limit,
  ease,
}: Readonly<{ value: number; limit: number; ease: number }>): number {
  if (value <= limit - ease) {
    return value;
  }
  return value >= limit + ease
    ? limit
    : limit - (limit + ease - value) ** 2 / (4 * ease);
}
