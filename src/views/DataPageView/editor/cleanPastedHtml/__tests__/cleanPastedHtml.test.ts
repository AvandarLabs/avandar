// @vitest-environment happy-dom
import { Editor, getSchema } from "@tiptap/core";
import { DOMParser as EditorDOMParser } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";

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
      _paste(
        [
          '<ol start="4"><li style="mso-list:l0 level1 lfo1">County</li></ol>',
          _wordEntry({ level: 2, marker: "4.1.", text: "City" }),
          '<ol start="5"><li style="mso-list:l0 level1 lfo1">Region</li></ol>',
        ].join(""),
      ),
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
      _paste(
        [
          '<ol start="4"><li style="mso-list:l0 level1 lfo1">County</li></ol>',
          _wordEntry({ level: 2, marker: "4.1.", text: "City" }),
          '<ol start="9"><li style="mso-list:l0 level1 lfo1">Region</li></ol>',
          '<ol start="1"><li style="mso-list:l0 level1 lfo1">State</li></ol>',
        ].join(""),
      ),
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
          ],
        },
      },
      {
        type: "list",
        list: {
          ordered: true,
          start: 9,
          items: [{ content: [_text("Region")] }],
        },
      },
      {
        type: "list",
        list: { ordered: true, items: [{ content: [_text("State")] }] },
      },
    ]);
  });

  it("keeps existing Word item paragraphs and their emphasis in the list", () => {
    expect(
      _paste(
        [
          '<ol start="4"><li style="mso-list:l0 level1 lfo1"><p><strong>County</strong></p></li></ol>',
          _wordEntry({ level: 2, marker: "4.1.", text: "City" }),
          '<ol start="5"><li style="mso-list:l0 level1 lfo1"><p style="mso-list:l0 level1 lfo1">Region</p></li></ol>',
        ].join(""),
      ),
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
  it("keeps table captions and separates cell lines", () => {
    expect(
      _paste(
        "<table><caption>Cases</caption><tr><td>12<br>34</td><td><p>One</p><p>Two</p></td></tr></table>",
      ),
    ).toEqual([
      _paragraph(_text("Cases")),
      _paragraph(_text("12 34\tOne Two")),
    ]);
  });

  it("retains closed slice metadata and rejects untrusted context", () => {
    expect(cleanPastedHtml('<h2 data-pm-slice="0 0 []">Hello</h2>')).toContain(
      'data-pm-slice="0 0 []"',
    );
    expect(
      cleanPastedHtml(
        `<h2 data-pm-slice='0 0 ["heading",{"level":99}]'>Hello</h2>`,
      ),
    ).not.toContain("data-pm-slice");
  });

  it("preserves quote and list text without empty blocks", () => {
    [
      "<blockquote><p>a</p><p>b</p></blockquote>",
      "<blockquote><blockquote><p>a</p></blockquote></blockquote>",
      "<blockquote><ul><li><p>a</p><p>b</p></li></ul></blockquote>",
      "<blockquote><h2>Title</h2></blockquote>",
      "<ul><li><h2>Title</h2><p>text</p></li></ul>",
    ].forEach((html) => {
      const blocks = JSON.stringify(_paste(html));
      expect(blocks).not.toContain('"content":[]');
      expect(blocks).toContain(html.includes("Title") ? "Title" : "a");
    });
  });

  it("pastes a copied whole heading as a separate block with a fresh id", () => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: [...createDataPageNodes(), DataPageUpkeep],
      content:
        '<h2 data-tile-id="heading">Hello</h2><p data-tile-id="paragraph">world</p>',
      editorProps: { transformPastedHTML: cleanPastedHtml },
    });
    const { doc } = editor.state;
    const { dom } = editor.view.serializeForClipboard(
      doc.slice(0, doc.child(0).nodeSize),
    );
    editor.commands.setTextSelection(doc.content.size - 1);
    editor.view.pasteHTML(dom.innerHTML);
    const blocks = DataPageEditorAdapter.fromEditor(editor.getJSON()).blocks;
    expect(
      blocks.map(({ type }) => {
        return type;
      }),
    ).toEqual(["heading", "paragraph", "heading"]);
    expect(blocks[2]).toMatchObject({
      type: "heading",
      level: 2,
      content: [_text("Hello")],
    });
    expect(blocks[0]?.type).toBe("heading");
    expect(blocks[2]?.type).toBe("heading");
    if (blocks[0]?.type === "heading" && blocks[2]?.type === "heading") {
      expect(blocks[0].id).not.toBe(blocks[2].id);
    }
    editor.destroy();
  });
});
