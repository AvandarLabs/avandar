/**
 * A column name as lower-case words without accents. camelCase is split, and
 * spaces and punctuation separate words, so `Fecha de Registro`,
 * `fechaDeRegistro`, and `FECHA_DE_REGISTRO` all read `fecha`, `de`,
 * `registro`. Use it to compare a column name with a word list, for example
 * to tell a date column or a personal column by its name.
 */
export function makeWordsFromColumnName(columnName: string): string[] {
  return columnName
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2")
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
    .normalize("NFD")
    .replace(/\p{Mn}+/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => {
      return word !== "";
    });
}
