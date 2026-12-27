// Minimal single-sheet OOXML workbook. Inline strings preserve phone numbers
// and prevent any visitor-entered value from being interpreted as a formula.
const utf = new TextEncoder();
const ns = "http://schemas.openxmlformats.org";
function xml(value: string) {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
function crc32(buffer: Uint8Array) {
  let c = -1;
  for (const byte of buffer) {
    c ^= byte;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ -1) >>> 0;
}
function zip(parts: Record<string, string>) {
  const files: BlobPart[] = [],
    index: BlobPart[] = [];
  let offset = 0,
    length = 0;
  for (const [path, content] of Object.entries(parts)) {
    const name = utf.encode(path),
      contentBytes = utf.encode(content),
      size = contentBytes.length;
    const local = new ArrayBuffer(30),
      l = new DataView(local);
    l.setUint32(0, 0x04034b50, true);
    l.setUint16(4, 20, true);
    l.setUint16(12, 33, true);
    l.setUint32(14, crc32(contentBytes), true);
    l.setUint32(18, size, true);
    l.setUint32(22, size, true);
    l.setUint16(26, name.length, true);
    const directory = new ArrayBuffer(46),
      d = new DataView(directory);
    d.setUint32(0, 0x02014b50, true);
    d.setUint16(4, 20, true);
    new Uint8Array(directory).set(new Uint8Array(local, 4), 6);
    d.setUint32(42, offset, true);
    files.push(local, name, contentBytes);
    index.push(directory, name);
    offset += 30 + name.length + size;
    length += 46 + name.length;
  }
  const end = new ArrayBuffer(22),
    e = new DataView(end);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, index.length / 2, true);
  e.setUint16(10, index.length / 2, true);
  e.setUint32(12, length, true);
  e.setUint32(16, offset, true);
  return new Blob([...files, ...index, end], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
export function workbook(rows: string[][]) {
  const sheet = rows
    .map(
      (row, i) =>
        '<row r="' +
        (i + 1) +
        '">' +
        row
          .map(
            (s, j) =>
              '<c r="' +
              String.fromCharCode(65 + j) +
              (i + 1) +
              '" t="inlineStr"><is><t xml:space="preserve">' +
              xml(s) +
              "</t></is></c>",
          )
          .join("") +
        "</row>",
    )
    .join("");
  const rel = (target: string, kind: string) =>
    '<Relationships xmlns="' +
    ns +
    '/package/2006/relationships"><Relationship Id="rId1" Type="' +
    ns +
    "/officeDocument/2006/relationships/" +
    kind +
    '" Target="' +
    target +
    '"/></Relationships>';
  return zip({
    "[Content_Types].xml":
      '<Types xmlns="' +
      ns +
      '/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels": rel("xl/workbook.xml", "officeDocument"),
    "xl/workbook.xml":
      '<workbook xmlns="' +
      ns +
      '/spreadsheetml/2006/main" xmlns:r="' +
      ns +
      '/officeDocument/2006/relationships"><sheets><sheet name="Visitors" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": rel("worksheets/sheet1.xml", "worksheet"),
    "xl/worksheets/sheet1.xml":
      '<worksheet xmlns="' +
      ns +
      '/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="' +
      rows[0].length +
      '" width="24" customWidth="1"/></cols><sheetData>' +
      sheet +
      '</sheetData><autoFilter ref="A1:' +
      String.fromCharCode(64 + rows[0].length) +
      rows.length +
      '"/></worksheet>',
  });
}
