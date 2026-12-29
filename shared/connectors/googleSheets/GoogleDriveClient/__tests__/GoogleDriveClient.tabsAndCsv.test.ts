import { describe, expect, it } from "vitest";
import {
  ACCESS_TOKEN,
  FILE_ID,
  makeDriveErrorResponse,
  makeRecordingFetch,
  makeVersionResponse,
} from "$/connectors/googleSheets/GoogleDriveClient/__tests__/GoogleDriveClient.fixtures.ts";
import {
  getGoogleSheetTabCsvExport,
  getGoogleSheetTabs,
  getStoredGoogleSheetTabCsv,
} from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveClient.ts";
import { GoogleDriveError } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveError.ts";
import type { GoogleDriveFetch } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveClient.types.ts";

function _tabsResponse(): Response {
  return new Response(
    JSON.stringify({
      sheets: [
        { properties: { sheetId: 0, title: "Countries", index: 0 } },
        { properties: { sheetId: 988142735, title: "Cities", index: 1 } },
      ],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

describe("getGoogleSheetTabs", () => {
  it("asks the Sheets API for tab properties and nothing else", async () => {
    // The field mask is the whole point: it is what makes listing a workbook's
    // tabs cost no cell data, which is what lets the user be asked which tab to
    // import before anything is downloaded.
    const { driveFetch, requests } = makeRecordingFetch([_tabsResponse()]);

    await getGoogleSheetTabs({
      fileId: FILE_ID,
      accessToken: ACCESS_TOKEN,
      driveFetch,
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]!.url).toBe(
      `https://sheets.googleapis.com/v4/spreadsheets/${FILE_ID}` +
        "?fields=sheets.properties(sheetId%2Ctitle%2Cindex)",
    );
    expect(requests[0]!.headers.Authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
  });

  it("returns every tab in workbook order", async () => {
    const { driveFetch } = makeRecordingFetch([_tabsResponse()]);

    const tabs = await getGoogleSheetTabs({
      fileId: FILE_ID,
      accessToken: ACCESS_TOKEN,
      driveFetch,
    });

    expect(tabs).toEqual([
      { sheetId: 0, title: "Countries", index: 0 },
      { sheetId: 988142735, title: "Cities", index: 1 },
    ]);
  });

  it("throws when the response carries no usable tab", async () => {
    // A body without tab properties would otherwise become an empty tab list,
    // which reads downstream as "this workbook has no tabs" rather than as the
    // API answering something we do not understand.
    const { driveFetch } = makeRecordingFetch([
      new Response(JSON.stringify({ sheets: [{}] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ]);

    await expect(
      getGoogleSheetTabs({
        fileId: FILE_ID,
        accessToken: ACCESS_TOKEN,
        driveFetch,
      }),
    ).rejects.toBeInstanceOf(GoogleDriveError);
  });
});

describe("getGoogleSheetTabCsvExport", () => {
  const CSV_TEXT = "country,indicator_value\nKenya,41\n";

  it("exports the one tab it was given, by gid", async () => {
    // `files.export` to `text/csv` renders only the first tab, so a per-tab
    // download has to address the tab itself. One dataset is one tab.
    const { driveFetch, requests } = makeRecordingFetch([
      makeVersionResponse("42"),
      new Response(CSV_TEXT, { status: 200 }),
    ]);

    const result = await getGoogleSheetTabCsvExport({
      fileId: FILE_ID,
      sheetId: 988142735,
      accessToken: ACCESS_TOKEN,
      driveFetch,
    });

    expect(result.csvText).toBe(CSV_TEXT);
    expect(requests[1]!.url).toBe(
      `https://docs.google.com/spreadsheets/d/${FILE_ID}/export` +
        "?format=csv&gid=988142735",
    );
  });

  it("reads the version before the tab, never after", async () => {
    // An edit landing between the two calls then pairs fresh rows with an old
    // version, which costs one extra download on the next freshness check.
    // The other order pairs stale rows with a new version, which a cache reads
    // as current and serves.
    const { driveFetch, requests } = makeRecordingFetch([
      makeVersionResponse("42"),
      new Response(CSV_TEXT, { status: 200 }),
    ]);

    const result = await getGoogleSheetTabCsvExport({
      fileId: FILE_ID,
      sheetId: 0,
      accessToken: ACCESS_TOKEN,
      driveFetch,
    });

    expect(result.sourceVersion).toBe("42");
    expect(requests[0]!.url).toContain("fields=version");
    expect(requests[1]!.url).toContain("format=csv");
  });

  it("maps a refused download onto a Drive error", async () => {
    const { driveFetch } = makeRecordingFetch([
      makeVersionResponse("42"),
      makeDriveErrorResponse(404),
    ]);

    await expect(
      getGoogleSheetTabCsvExport({
        fileId: FILE_ID,
        sheetId: 0,
        accessToken: ACCESS_TOKEN,
        driveFetch,
      }),
    ).rejects.toBeInstanceOf(GoogleDriveError);
  });
});

describe("getStoredGoogleSheetTabCsv", () => {
  const FIRST_TAB_CSV = "city,population\nBogota,7900000\n";
  const SECOND_TAB_CSV = "county,residents\nNairobi,4400000\n";

  // Answers the tab list, the version read and the tab export. The two tabs
  // return different CSV, so an assertion about one cannot pass while the
  // other was downloaded.
  const driveFetch: GoogleDriveFetch = async (url) => {
    if (url.includes("sheets.googleapis.com")) {
      return new Response(
        JSON.stringify({
          sheets: [
            { properties: { sheetId: 0, title: "Cities", index: 0 } },
            { properties: { sheetId: 77, title: "Q3 data", index: 1 } },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (url.includes("fields=version")) {
      return makeVersionResponse("12");
    }
    return new Response(
      url.includes("gid=77") ? SECOND_TAB_CSV : FIRST_TAB_CSV,
      { status: 200 },
    );
  };

  it("downloads the stored tab, resolved by name", async () => {
    const result = await getStoredGoogleSheetTabCsv({
      fileId: FILE_ID,
      sheetName: "Q3 data",
      accessToken: ACCESS_TOKEN,
      driveFetch,
    });

    expect(result.csvText).toBe(SECOND_TAB_CSV);
    expect(result.sourceVersion).toBe("12");
  });

  it("reads the first tab when the stored tab name is null", async () => {
    // `null` is what rows written before the tab column carry, and it means
    // the workbook's first tab. Resolving it to anything else would silently
    // re-point a dataset at another tab's rows.
    const result = await getStoredGoogleSheetTabCsv({
      fileId: FILE_ID,
      sheetName: null,
      accessToken: ACCESS_TOKEN,
      driveFetch,
    });

    expect(result.csvText).toBe(FIRST_TAB_CSV);
  });

  it("names the tab when a rename means it is no longer there", async () => {
    // A tab is stored by title, and a title is renameable. Failing by name
    // beats returning some other tab's rows.
    await expect(
      getStoredGoogleSheetTabCsv({
        fileId: FILE_ID,
        sheetName: "Renamed away",
        accessToken: ACCESS_TOKEN,
        driveFetch,
      }),
    ).rejects.toMatchObject({
      code: "sheet-not-found",
      reason: "Renamed away",
    });
  });
});
