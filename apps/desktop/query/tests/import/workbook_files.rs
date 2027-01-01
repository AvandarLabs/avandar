//! Writes workbooks for tests, also ones that no app would write.

use std::{
    fmt::Write as _,
    io::{Cursor, Read, Seek, Write},
};

use zip::{CompressionMethod, ZipWriter, write::SimpleFileOptions};

const SPREADSHEET: &str = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELATIONSHIPS: &str = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE: &str = "http://schemas.openxmlformats.org/package/2006/relationships";

/// The name of a part and what it contains.
pub type Part = (String, Vec<u8>);

/// One sheet. Its cells follow each other without gaps, starting in `A1`.
pub struct Sheet {
    name: String,
    rows: String,
}

impl Sheet {
    pub fn new(name: &str) -> Self {
        Self {
            name: name.to_owned(),
            rows: String::new(),
        }
    }

    /// Adds a row of cells, each a whole `<c>` element.
    pub fn row(&mut self, cells: &[&str]) {
        write!(self.rows, "<row>{}</row>", cells.concat()).unwrap();
    }

    /// Adds anything, for example a row that is wrong.
    pub fn raw(&mut self, xml: &str) {
        self.rows.push_str(xml);
    }

    fn xml(&self) -> String {
        format!("{}{}{SHEET_END}", sheet_start(), self.rows)
    }
}

/// What stands before the rows of a sheet.
pub fn sheet_start() -> String {
    format!("<worksheet xmlns=\"{SPREADSHEET}\"><sheetData>")
}

/// What stands after the rows of a sheet.
pub const SHEET_END: &str = "</sheetData></worksheet>";

/// A sheet with a header row and then `num_rows` rows of numbers.
pub fn numbers(num_rows: u32, num_columns: u32) -> Sheet {
    let mut sheet = Sheet::new("Numbers");
    let header = (0..num_columns).map(|column| format!("<c t=\"str\"><v>n{column}</v></c>"));
    sheet.raw(&format!("<row>{}</row>", header.collect::<String>()));
    for row in 0..num_rows {
        let cells = (0..num_columns).map(|column| format!("<c><v>{}</v></c>", row + column));
        sheet.raw(&format!("<row>{}</row>", cells.collect::<String>()));
    }
    sheet
}

/// A sheet with a header row and then a row for each of [`different_texts`].
pub fn long_texts(num_rows: u64, text_bytes: usize) -> Sheet {
    let mut sheet = Sheet::new("Texts");
    sheet.row(&["<c t=\"str\"><v>text</v></c>"]);
    for text in different_texts(num_rows, text_bytes) {
        sheet.row(&[&format!("<c t=\"str\"><v>{text}</v></c>")]);
    }
    sheet
}

/// Texts of more than `text_bytes` bytes each, which start with their number and
/// a space. They are all different and do not compress well.
pub fn different_texts(num_texts: u64, text_bytes: usize) -> impl Iterator<Item = String> {
    let mut digits = String::new();
    for number in 0..4096 {
        write!(digits, "{:016x}", spread(number)).unwrap();
    }
    (0..num_texts).map(move |number| {
        let start = usize::try_from(spread(number)).unwrap() % (digits.len() - text_bytes);
        format!("{number} {}", &digits[start..start + text_bytes])
    })
}

/// Turns numbers that follow each other into ones that share no digits.
pub const fn spread(number: u64) -> u64 {
    number.wrapping_mul(0x9e37_79b9_7f4a_7c15)
}

/// The parts of a workbook. The sheets are `xl/worksheets/sheet1.xml` and so
/// on.
pub fn parts(sheets: &[Sheet]) -> Vec<Part> {
    let mut parts = frame(sheets.iter().map(|sheet| sheet.name.as_str()));
    for (index, sheet) in sheets.iter().enumerate() {
        parts.push((sheet_part(index), sheet.xml().into_bytes()));
    }
    parts
}

fn sheet_part(index: usize) -> String {
    format!("xl/worksheets/sheet{}.xml", index + 1)
}

/// Every part of a workbook but the sheets themselves and their shared texts.
/// The style 1 shows a number as a date.
pub fn frame<'a>(names: impl Iterator<Item = &'a str>) -> Vec<Part> {
    let mut sheets = String::new();
    let mut links = String::new();
    for (index, name) in names.enumerate() {
        let id = index + 1;
        write!(
            sheets,
            "<sheet name=\"{name}\" sheetId=\"{id}\" r:id=\"r{id}\"/>"
        )
        .unwrap();
        write!(
            links,
            "<Relationship Id=\"r{id}\" Type=\"{RELATIONSHIPS}/worksheet\" \
             Target=\"worksheets/sheet{id}.xml\"/>"
        )
        .unwrap();
    }
    let root = format!(
        "<Relationships xmlns=\"{PACKAGE}\"><Relationship Id=\"r1\" \
         Type=\"{RELATIONSHIPS}/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>"
    );
    let workbook = format!(
        "<workbook xmlns=\"{SPREADSHEET}\" xmlns:r=\"{RELATIONSHIPS}\">\
         <sheets>{sheets}</sheets></workbook>"
    );
    let links = format!(
        "<Relationships xmlns=\"{PACKAGE}\">{links}<Relationship Id=\"s1\" \
         Type=\"{RELATIONSHIPS}/sharedStrings\" Target=\"sharedStrings.xml\"/>\
         <Relationship Id=\"s2\" Type=\"{RELATIONSHIPS}/styles\" Target=\"styles.xml\"/>\
         </Relationships>"
    );
    let styles = format!(
        "<styleSheet xmlns=\"{SPREADSHEET}\"><cellXfs count=\"2\"><xf numFmtId=\"0\"/>\
         <xf numFmtId=\"14\" applyNumberFormat=\"1\"/></cellXfs></styleSheet>"
    );
    [
        ("_rels/.rels", root),
        ("xl/workbook.xml", workbook),
        ("xl/_rels/workbook.xml.rels", links),
        ("xl/styles.xml", styles),
    ]
    .map(|(name, xml)| (name.to_owned(), xml.into_bytes()))
    .into()
}

/// How many bytes the parts have together, which is what a workbook unpacks to.
pub fn unpacked_bytes(parts: &[Part]) -> u64 {
    parts.iter().map(|(_, bytes)| bytes.len() as u64).sum()
}

pub fn workbook(sheets: &[Sheet]) -> Vec<u8> {
    archive(&parts(sheets))
}

pub fn archive(parts: &[Part]) -> Vec<u8> {
    let mut archive = Archive::new(Cursor::new(Vec::new()));
    for (name, bytes) in parts {
        archive.add(name, bytes);
    }
    archive.finish().into_inner()
}

/// An archive that keeps each part as it is, so a test can find a byte in it.
pub fn uncompressed(parts: &[Part]) -> Vec<u8> {
    let mut archive = Archive::new(Cursor::new(Vec::new()));
    for (name, bytes) in parts {
        archive.start_as(name, CompressionMethod::Stored);
        archive.write_all(bytes).unwrap();
    }
    archive.finish().into_inner()
}

/// An archive that is written piece by piece, for parts that are too large to
/// keep.
pub struct Archive<W: Write + Seek>(ZipWriter<W>);

impl<W: Write + Seek> Archive<W> {
    pub fn new(output: W) -> Self {
        Self(ZipWriter::new(output))
    }

    /// Adds a whole part.
    pub fn add(&mut self, name: &str, bytes: &[u8]) {
        if bytes.is_empty() {
            // Starting to compress takes far longer than writing nothing.
            self.start_as(name, CompressionMethod::Stored);
        } else {
            self.start(name);
            self.write_all(bytes).unwrap();
        }
    }

    /// Starts the next part. What is written from now on belongs to it.
    pub fn start(&mut self, name: &str) {
        self.start_as(name, CompressionMethod::Deflated);
    }

    fn start_as(&mut self, name: &str, method: CompressionMethod) {
        let level = (method == CompressionMethod::Deflated).then_some(1);
        let options = SimpleFileOptions::default()
            .compression_method(method)
            .compression_level(level);
        self.0.start_file(name, options).unwrap();
    }

    pub fn write_zeros(&mut self, length: u64) {
        std::io::copy(&mut std::io::repeat(0).take(length), self).unwrap();
    }

    pub fn finish(self) -> W {
        self.0.finish().unwrap()
    }
}

impl<W: Write + Seek> Write for Archive<W> {
    fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
        self.0.write(bytes)
    }

    fn flush(&mut self) -> std::io::Result<()> {
        self.0.flush()
    }
}
