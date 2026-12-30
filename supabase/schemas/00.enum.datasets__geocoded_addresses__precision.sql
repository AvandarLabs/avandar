/**
 * How closely a found location pins its address.
 *
 * Enum values:
 *
 * `address` - A building or a named place.
 *
 * `street` - A street, or a full-address match of an unknown kind.
 *
 * `district` - A neighbourhood, district, postcode, city, or county.
 *
 * `region` - A state or a country.
 *
 * Note: Keep new values at the end. Moving one is not a rename, it forces a
 * full rebuild of the type and a rewrite of every column using it.
 */
create type public.datasets__geocoded_addresses__precision as enum(
  'address',
  'street',
  'district',
  'region'
);
