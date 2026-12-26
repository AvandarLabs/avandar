// @vitest-environment happy-dom
import { getSchema } from "@tiptap/core";
import { DOMParser as EditorDOMParser } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";

const editorParser = EditorDOMParser.fromSchema(
  getSchema(createDataPageNodes()),
);

/** The blocks a page has after pasting some HTML, without their ids. */
function _paste(html: string): unknown[] {
  const element = document.createElement("div");
  element.innerHTML = cleanPastedHtml(html);
  const { blocks } = DataPageEditorAdapter.fromEditor(
    editorParser.parse(element).toJSON(),
  );
  return blocks.map((block) => {
    return Object.fromEntries(
      Object.entries(block).filter(([name]) => {
        return name !== "id";
      }),
    );
  });
}

function _text(text: string, ...marks: string[]): unknown {
  return marks.length > 0
    ? {
        type: "text",
        text,
        marks: marks.map((type) => {
          return { type };
        }),
      }
    : { type: "text", text };
}

function _paragraph(...content: unknown[]): unknown {
  return { type: "paragraph", content };
}

function _wordEntry(
  options: Readonly<{ level: number; marker: string; text: string }>,
): string {
  const { level, marker, text } = options;
  return `<p class="MsoListParagraph" style="margin-left:.5in;mso-list:l0 level${level} lfo1"><!--[if !supportLists]--><span style="font-family:Symbol"><span style="mso-list:Ignore">${marker}<span style="font:7.0pt Times">&nbsp;&nbsp;</span></span></span><!--[endif]-->${text}<o:p></o:p></p>`;
}

describe("cleanPastedHtml", () => {
  it("keeps headings, emphasis, and links from Word", () => {
    expect(
      _paste(
        `<h2 style="color:#2F5496">Findings<o:p></o:p></h2><p class="MsoNormal">Cases <b style="mso-bidi-font-weight:normal">fell</b> in <a href="https://example.org/ca">California</a>.<o:p></o:p></p>`,
      ),
    ).toEqual([
      { type: "heading", level: 2, content: [_text("Findings")] },
      _paragraph(
        _text("Cases "),
        _text("fell", "bold"),
        _text(" in "),
        {
          type: "text",
          text: "California",
          marks: [{ type: "link", attrs: { href: "https://example.org/ca" } }],
        },
        _text("."),
      ),
    ]);
  });

  it("makes real lists of Word's list paragraphs, with their levels", () => {
    expect(
      _paste(
        [
          _wordEntry({ level: 1, marker: "·", text: "Counties" }),
          _wordEntry({ level: 2, marker: "o", text: "Fresno" }),
          _wordEntry({ level: 2, marker: "o", text: "Kern" }),
          _wordEntry({ level: 1, marker: "·", text: "Months" }),
          `<p class="MsoNormal">Then</p>`,
          _wordEntry({ level: 1, marker: "1.", text: "Call" }),
          _wordEntry({ level: 1, marker: "2.", text: "Report" }),
        ].join("\n"),
      ),
    ).toEqual([
      {
        type: "list",
        list: {
          ordered: false,
          items: [
            {
              content: [_text("Counties")],
              lists: [
                {
                  ordered: false,
                  items: [
                    { content: [_text("Fresno")] },
                    { content: [_text("Kern")] },
                  ],
                },
              ],
            },
            { content: [_text("Months")] },
          ],
        },
      },
      _paragraph(_text("Then")),
      {
        type: "list",
        list: {
          ordered: true,
          items: [{ content: [_text("Call")] }, { content: [_text("Report")] }],
        },
      },
    ]);
  });

  it("keeps Word picture bullets with numeric alt text in one bullet list", () => {
    expect(
      _paste(
        [
          _wordEntry({ level: 1, marker: "·", text: "County" }),
          _wordEntry({
            level: 1,
            marker: '<img src="bullet.png" alt="2.">',
            text: "Region",
          }),
          _wordEntry({ level: 1, marker: "·", text: "State" }),
        ].join(""),
      ),
    ).toEqual([
      {
        type: "list",
        list: {
          ordered: false,
          items: [
            { content: [_text("County")] },
            { content: [_text("Region")] },
            { content: [_text("State")] },
          ],
        },
      },
    ]);
  });

  it("nests Word list paragraphs between numbered list elements", () => {
    expect(
      _paste([
        '<ol start="4"><li style="mso-list:l0 level1 lfo1">County</li></ol>',
        _wordEntry({ level: 2, marker: "4.1.", text: "City" }),
        '<ol start="5"><li style="mso-list:l0 level1 lfo1">Region</li></ol>',
      ].join("")),
    ).toEqual([
      {
        type: "list",
        list: {
          ordered: true,
          start: 4,
          items: [
            {
              content: [_text("County")],
              lists: [{ ordered: true, items: [{ content: [_text("City")] }] }],
            },
            { content: [_text("Region")] },
          ],
        },
      },
    ]);
  });

  it("keeps explicit Word numbering changes after a nested item", () => {
    expect(
      _paste([
        '<ol start="4"><li style="mso-list:l0 level1 lfo1">County</li></ol>',
        _wordEntry({ level: 2, marker: "4.1.", text: "City" }),
        '<ol start="9"><li style="mso-list:l0 level1 lfo1">Region</li></ol>',
        '<ol start="1"><li style="mso-list:l0 level1 lfo1">State</li></ol>',
      ].join("")),
    ).toEqual([
      {
        type: "list",
        list: {
          ordered: true,
          start: 4,
          items: [{
            content: [_text("County")],
            lists: [{ ordered: true, items: [{ content: [_text("City")] }] }],
          }],
        },
      },
      {
        type: "list",
        list: { ordered: true, start: 9, items: [{ content: [_text("Region")] }] },
      },
      {
        type: "list",
        list: { ordered: true, items: [{ content: [_text("State")] }] },
      },
    ]);
  });

  it("keeps existing Word item paragraphs and their emphasis in the list", () => {
    expect(
      _paste([
        '<ol start="4"><li style="mso-list:l0 level1 lfo1"><p><strong>County</strong></p></li></ol>',
        _wordEntry({ level: 2, marker: "4.1.", text: "City" }),
        '<ol start="5"><li style="mso-list:l0 level1 lfo1"><p style="mso-list:l0 level1 lfo1">Region</p></li></ol>',
      ].join("")),
    ).toEqual([
      {
        type: "list",
        list: {
          ordered: true,
          start: 4,
          items: [
            {
              content: [_text("County", "bold")],
              lists: [{ ordered: true, items: [{ content: [_text("City")] }] }],
            },
            { content: [_text("Region")] },
          ],
        },
      },
    ]);
  });

  it("uses the list number without repeating a Word marker in the item text", () => {
    expect(
      _paste(
        '<ol start="0"><li style="mso-list:l0 level1 lfo1"><p><span style="mso-list:Ignore">0.<span>&nbsp;</span></span><strong>County</strong></p></li></ol>',
      ),
    ).toEqual([
      {
        type: "list",
        list: {
          ordered: true,
          start: 0,
          items: [{ content: [_text("County", "bold")] }],
        },
      },
    ]);
  });

  it("keeps a typed marker when the Word fragment has no list metadata", () => {
    expect(
      _paste('<p><span style="mso-list:Ignore">1.</span> County</p>'),
    ).toEqual([_paragraph(_text("1. County"))]);
  });

  it("keeps a typed marker in a bare Word list item", () => {
    expect(
      _paste(
        '<li style="mso-list:l0 level1 lfo1"><p><span style="mso-list:Ignore">7.</span> County</p></li>',
      ),
    ).toEqual([
      {
        type: "list",
        list: { ordered: false, items: [{ content: [_text("7. County")] }] },
      },
    ]);
  });

  it("uses default numbering for a standalone Word list with an empty start", () => {
    expect(
      _paste(
        '<ol start=""><li style="mso-list:l0 level1 lfo1">County</li></ol>',
      ),
    ).toEqual([
      {
        type: "list",
        list: { ordered: true, items: [{ content: [_text("County")] }] },
      },
    ]);
  });

  it("continues Word numbering when the next fragment has a blank start", () => {
    expect(
      _paste([
        '<ol start="4"><li style="mso-list:l0 level1 lfo1">County</li></ol>',
        _wordEntry({ level: 2, marker: "4.1.", text: "City" }),
        '<ol start=" "><li style="mso-list:l0 level1 lfo1">Region</li></ol>',
      ].join("")),
    ).toEqual([
      {
        type: "list",
        list: {
          ordered: true,
          start: 4,
          items: [
            {
              content: [_text("County")],
              lists: [{ ordered: true, items: [{ content: [_text("City")] }] }],
            },
            { content: [_text("Region")] },
          ],
        },
      },
    ]);
  });

  it.each([
    [
      "a Word list paragraph",
      `</li></ol>${_wordEntry({ level: 2, marker: "4.1.", text: "City" })}`,
    ],
    [
      "a nested HTML list",
      '<ol><li>City</li></ol></li></ol>',
    ],
  ])("keeps both paragraphs in the same Word item above %s", (_label, children) => {
    expect(
      _paste(
        '<ol start="4"><li style="mso-list:l0 level1 lfo1"><p><strong>County</strong></p>\n<!-- Word -->\n<p>See <em>details</em></p>' +
          children,
      ),
    ).toEqual([
      {
        type: "list",
        list: {
          ordered: true,
          start: 4,
          items: [
            {
              content: [
                _text("County", "bold"),
                { type: "hardBreak" },
                _text("See "),
                _text("details", "italic"),
              ],
              lists: [{ ordered: true, items: [{ content: [_text("City")] }] }],
            },
          ],
        },
      },
    ]);
  });

  it.each([
    ["text", "Intervening"],
    ["an inline element", "<strong>Intervening</strong>"],
    ["an image with alt text", '<img src="map.png" alt="Intervening">'],
  ])("preserves the order of Word item paragraphs around %s", (_label, middle) => {
    const blocks = _paste(
      `<ol><li style="mso-list:l0 level1 lfo1"><p>County</p>${middle}<p>Region</p></li></ol>`,
    );
    expect(JSON.stringify(blocks)).toMatch(/County.*Intervening.*Region/);
  });

  it.each([
    ["an empty span", "<span></span>"],
    ["nested spans with indentation", "<span><span>\n </span></span>"],
    ["an image without alt text", '<img src="map.png">'],
  ])("keeps Word item paragraphs together across %s", (_label, middle) => {
    expect(
      _paste(
        `<ol start="4"><li style="mso-list:l0 level1 lfo1"><p>County</p>${middle}<p><em>Region</em></p></li></ol>`,
      ),
    ).toEqual([
      {
        type: "list",
        list: {
          ordered: true,
          start: 4,
          items: [
            {
              content: [
                _text("County"),
                { type: "hardBreak" },
                _text("Region", "italic"),
              ],
            },
          ],
        },
      },
    ]);
  });

  it("keeps a nested list before text that follows it in a Word item", () => {
    const contents = "<p>County</p><ul><li>City</li></ul><p>Region</p>";
    const blocks = _paste(
      `<ol start="4"><li style="mso-list:l0 level1 lfo1">${contents}</li></ol>`,
    );
    expect(blocks).toEqual(_paste(`<ol start="4"><li>${contents}</li></ol>`));
    expect(JSON.stringify(blocks)).toMatch(/County.*City.*Region/);
  });

  it("keeps text between separate Word list fragments", () => {
    expect(
      _paste([
        _wordEntry({ level: 1, marker: "·", text: "County" }),
        "Intervening",
        _wordEntry({ level: 1, marker: "·", text: "Region" }),
      ].join("")),
    ).toEqual([
      {
        type: "list",
        list: { ordered: false, items: [{ content: [_text("County")] }] },
      },
      _paragraph(_text("Intervening")),
      {
        type: "list",
        list: { ordered: false, items: [{ content: [_text("Region")] }] },
      },
    ]);
  });

  it("continues Word numbering after text between list fragments", () => {
    expect(
      _paste([
        '<ol start="4"><li style="mso-list:l0 level1 lfo1">County</li></ol>',
        "Intervening",
        _wordEntry({ level: 1, marker: "5.", text: "Region" }),
        _wordEntry({ level: 1, marker: "6.", text: "State" }),
      ].join("")),
    ).toEqual([
      {
        type: "list",
        list: {
          ordered: true,
          start: 4,
          items: [{ content: [_text("County")] }],
        },
      },
      _paragraph(_text("Intervening")),
      {
        type: "list",
        list: {
          ordered: true,
          start: 5,
          items: [{ content: [_text("Region")] }, { content: [_text("State")] }],
        },
      },
    ]);
  });

  it("keeps adjacent Word list types at each level", () => {
    expect(
      _paste(
        [
          _wordEntry({ level: 1, marker: "1.", text: "First" }),
          _wordEntry({ level: 2, marker: "1.", text: "Nested number" }),
          _wordEntry({ level: 2, marker: "·", text: "Nested bullet" }),
          _wordEntry({ level: 2, marker: "2.", text: "Another number" }),
          _wordEntry({ level: 1, marker: "·", text: "Second" }),
          _wordEntry({ level: 1, marker: "2.", text: "Third" }),
        ].join(""),
      ),
    ).toEqual([
      {
        type: "list",
        list: {
          ordered: true,
          items: [{
            content: [_text("First")],
            lists: [
              { ordered: true, items: [{ content: [_text("Nested number")] }] },
              { ordered: false, items: [{ content: [_text("Nested bullet")] }] },
              { ordered: true, items: [{ content: [_text("Another number")] }] },
            ],
          }],
        },
      },
      {
        type: "list",
        list: { ordered: false, items: [{ content: [_text("Second")] }] },
      },
      {
        type: "list",
        list: { ordered: true, items: [{ content: [_text("Third")] }] },
      },
    ]);
  });

  it("converts tables and images from another ProseMirror editor", () => {
    expect(_paste(
      '<table data-pm-slice="1 1 []"><tr><td>County</td><td>Cases</td></tr></table><p><img src="map.png" alt="Map"></p>',
    )).toEqual([
      _paragraph(_text("County\tCases")),
      _paragraph(_text("Map")),
    ]);
  });

  it("keeps struck text in content copied from a data page", () => {
    expect(_paste(
      '<p data-tile-id="p" data-pm-slice="1 1 []"><s>Old</s></p>',
    )).toEqual([
      _paragraph(_text("Old", "strike")),
    ]);
  });

  it("does not make everything from Google Docs bold", () => {
    expect(
      _paste(
        `<b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr"><span style="font-weight:400">Cases </span><span style="font-weight:700">fell</span></p><ul><li dir="ltr" aria-level="1"><p dir="ltr"><span>Fresno</span></p></li><ul><li dir="ltr" aria-level="2"><p dir="ltr"><span>City</span></p></li></ul></ul></b>`,
      ),
    ).toEqual([
      _paragraph(_text("Cases "), _text("fell", "bold")),
      {
        type: "list",
        list: {
          ordered: false,
          items: [
            {
              content: [_text("Fresno")],
              lists: [
                { ordered: false, items: [{ content: [_text("City")] }] },
              ],
            },
          ],
        },
      },
    ]);
  });

  it("makes one line of each table row", () => {
    expect(
      _paste(
        `<table><tr><th>County</th><th>Cases</th></tr><tr><td><p>Kern</p></td><td>1,204</td></tr></table>`,
      ),
    ).toEqual([
      _paragraph(_text("County\tCases")),
      _paragraph(_text("Kern\t1,204")),
    ]);
  });

  it.each([
    ["a picture without a description", `<p>A<img src="x.png">B</p>`, "AB"],
    ["a picture's file", `<p><img src="x.png" alt="A map"></p>`, "A map"],
    ["deleted text", `<p>A<del>old</del>B</p>`, "AB"],
    ["a link to a footnote", `<p>A<a href="#_ftn1">[1]</a></p>`, "A"],
    [
      "a Word footnote with an absolute href",
      `<p>A<a href="https://example.org/page#_ftn1" name="_ftnref1">[1]</a></p>`,
      "A",
    ],
    ["a link that runs script", `<p><a href="javascript:x()">A</a></p>`, "A"],
    ["colors and sizes", `<p><font color="red" size="7">A</font></p>`, "A"],
  ])("leaves out %s", (_name, html, text) => {
    expect(_paste(html)).toEqual([_paragraph(_text(text))]);
  });

  it("makes the smallest headings level 4", () => {
    expect(_paste("<h6>Notes</h6>")).toEqual([
      { type: "heading", level: 4, content: [_text("Notes")] },
    ]);
  });

  it("keeps the blocks and fields of content copied from a data page", () => {
    expect(
      _paste(
        `<p data-tile-id="p" data-page-align="&quot;center&quot;" data-pm-slice="0 0 []">Cases</p><div data-page-gadget="" data-page-kind="&quot;chart&quot;" data-page-settings="{}"></div>`,
      ),
    ).toEqual([
      { type: "paragraph", align: "center", content: [_text("Cases")] },
      { type: "gadget", kind: "chart", settings: {} },
    ]);
  });

  it("ignores a field that the page format would refuse", () => {
    expect(
      _paste(
        `<p data-page-align="&quot;diagonal&quot;" data-page-spaceabove="-4">Cases</p>`,
      ),
    ).toEqual([_paragraph(_text("Cases"))]);
  });
});
