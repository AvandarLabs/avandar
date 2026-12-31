/**
 * The rows the page filter specs import, and the numbers computed from them
 * that their blocks then show.
 */

/** The cases of each county on the first day of some months. */
export const CASE_ROWS = [
  { county: "Alameda", date: "2020-01-01", cases: 2 },
  { county: "Alameda", date: "2020-02-01", cases: 3 },
  { county: "Kern", date: "2020-01-01", cases: 4 },
  { county: "Kern", date: "2020-02-01", cases: 6 },
  { county: "Orange", date: "2020-01-01", cases: 20 },
  { county: "Orange", date: "2020-03-01", cases: 30 },
];

/** Alpine has beds and no cases, so choosing it leaves the cases empty. */
export const BED_ROWS = [
  { county: "Alameda", beds: 100 },
  { county: "Alpine", beds: 5 },
  { county: "Kern", beds: 50 },
];

/** Fields enough that their list is as tall as it gets. */
const CLINIC_DETAILS = Object.fromEntries(
  Array.from({ length: 10 }, (_, index) => {
    return [`detail_${index + 1}`, "none"];
  }),
);

/** Doses given at two clinics, which have no county. */
export const CLINIC_ROWS = [
  { clinic: "North", doses: 7, ...CLINIC_DETAILS },
  { clinic: "South", doses: 9, ...CLINIC_DETAILS },
];

/** The file the case rows are imported from. */
export const CASES_FILE = "cases.csv";

/** The file the bed rows are imported from. */
export const BEDS_FILE = "hospital-beds.csv";

/** The file the clinic rows are imported from. */
export const CLINICS_FILE = "clinics.csv";

type CaseRow = (typeof CASE_ROWS)[number];

function _sumCases(rows: readonly CaseRow[]): number {
  return rows.reduce((total, { cases }) => {
    return total + cases;
  }, 0);
}

/** The cases of each month, in order, in one county or in all of them. */
export function getMonthTotals(county?: string): number[] {
  const rows = CASE_ROWS.filter((row) => {
    return !county || row.county === county;
  });
  const months = [
    ...new Set(
      rows.map(({ date }) => {
        return date;
      }),
    ),
  ].toSorted();
  return months.map((month) => {
    return _sumCases(
      rows.filter(({ date }) => {
        return date === month;
      }),
    );
  });
}

/** Each county's part of all cases, in percent. */
export function getShares(): Record<string, number> {
  const total = _sumCases(CASE_ROWS);
  return Object.fromEntries(
    CASE_ROWS.map(({ county }) => {
      const cases = _sumCases(
        CASE_ROWS.filter((row) => {
          return row.county === county;
        }),
      );
      return [county, (100 * cases) / total];
    }),
  );
}

/** All cases. */
export const TOTAL = _sumCases(CASE_ROWS);

/** The cases of one county. */
export const KERN_TOTAL = _sumCases(
  CASE_ROWS.filter(({ county }) => {
    return county === "Kern";
  }),
);
