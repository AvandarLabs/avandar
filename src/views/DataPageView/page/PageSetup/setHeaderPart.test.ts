import { describe, expect, it } from "vitest";
import { isHeaderPartOn, setHeaderPart } from "./setHeaderPart";

describe("header parts", () => {
  it("turns parts on and removes them while preserving the title", () => {
    const header = { title: "Title" };
    expect(setHeaderPart(header, { part: "cover", isOn: true })).toEqual({
      ...header,
      cover: { picture: null, alt: "" },
    });
    expect(setHeaderPart(header, { part: "subtitle", isOn: true })).toEqual({
      ...header,
      subtitle: "",
    });
    expect(setHeaderPart(header, { part: "byline", isOn: true })).toEqual({
      ...header,
      author: "",
      date: "",
    });
    expect(
      setHeaderPart(
        { ...header, author: "A", date: "D" },
        { part: "byline", isOn: false },
      ),
    ).toEqual(header);
    expect(isHeaderPartOn({ ...header, date: "" }, "byline")).toBe(true);
  });
  it("restores only the byline fields that were present", () => {
    expect(
      setHeaderPart(
        { title: "Title" },
        { part: "byline", isOn: true, restored: { author: "A" } },
      ),
    ).toEqual({ title: "Title", author: "A" });
  });
  it("restores a removed picture", () => {
    const cover = { picture: null, alt: "Description" };
    expect(
      setHeaderPart(
        { title: "Title" },
        { part: "cover", isOn: true, restored: { cover } },
      ).cover,
    ).toEqual(cover);
  });
});
