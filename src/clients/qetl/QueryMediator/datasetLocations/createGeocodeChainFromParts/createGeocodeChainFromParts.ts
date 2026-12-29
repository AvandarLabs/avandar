import { MAX_CHAIN_LEVELS } from "$/utils/geocoding/geocoding.constants";
import type {
  AddressPartsRow,
  GeocodeChain,
  GeocodeChainLevel,
} from "$/utils/geocoding/geocoding.types";
import { valNotEq } from "@avandar/utils";

function _buildLevelText(options: {
  parts: readonly string[];
  level: number;
  countryName: string;
}): string | undefined {
  const { parts, level, countryName } = options;
  const levelParts = parts.slice(level).filter(valNotEq(""));
  if (levelParts.length === 0) {
    return undefined;
  }
  const trimmedCountryName = countryName.trim();
  return trimmedCountryName === ""
    ? levelParts.join(", ")
    : [...levelParts, trimmedCountryName].join(", ");
}

/**
 * Builds what the server looks up for one distinct address. Level N leaves
 * out the first N address columns and ends with the country's name, for up
 * to MAX_CHAIN_LEVELS levels. A level with no address part is dropped.
 * When two levels have the same text, only the higher level is kept, so a
 * row with a blank street starts at its district and is treated as an
 * area. A blank country name adds nothing.
 *
 * @param options.row One distinct address from the collecting read.
 * @param options.countryName The country's name in the chosen language.
 * @returns The chain, most specific level first.
 */
export function createGeocodeChainFromParts(
  options: Readonly<{
    row: AddressPartsRow;
    countryName: string;
  }>,
): GeocodeChain {
  const { row, countryName } = options;
  const levelCount = Math.min(MAX_CHAIN_LEVELS, row.parts.length);
  const candidateLevels = Array.from(
    { length: levelCount },
    (_element, level) => {
      return {
        level,
        text: _buildLevelText({ parts: row.parts, level, countryName }),
      };
    },
  ).filter((candidate): candidate is GeocodeChainLevel => {
    return candidate.text !== undefined;
  });
  const levels = candidateLevels.filter((candidate, index) => {
    return !candidateLevels.slice(index + 1).some((laterLevel) => {
      return laterLevel.text === candidate.text;
    });
  });
  return { addressKey: row.addressKey, addressText: row.addressText, levels };
}
