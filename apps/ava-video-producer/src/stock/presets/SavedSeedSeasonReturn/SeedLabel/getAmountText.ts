/** An amount as it is written, for example "3.01 kg". */
export function getAmountText({
  hundredths,
  unit,
}: Readonly<{ hundredths: number; unit: string }>): string {
  return `${hundredths / 100} ${unit}`;
}
