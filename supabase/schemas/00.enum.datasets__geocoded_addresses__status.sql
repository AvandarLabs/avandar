/**
 * Whether one distinct address of a dataset has a location.
 *
 * Enum values:
 *
 * `found` - The address has coordinates, from a lookup or placed by hand.
 *
 * `not_found` - No lookup level matched the address.
 *
 * Note: Keep new values at the end. Moving one is not a rename, it forces a
 * full rebuild of the type and a rewrite of every column using it.
 */
create type public.datasets__geocoded_addresses__status as enum('found', 'not_found');
