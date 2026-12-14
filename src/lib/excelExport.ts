import { CategoryItem, Series } from "@/types/video";

type CellValue = string | number | boolean | null | undefined;

export interface ExcelSheet {
  name: string;
  headers: string[];
  rows: CellValue[][];
  colWidths?: number[];
}

function sanitizeXmlText(val: string): string {
  let cleaned = "";
  for (let i = 0; i < val.length; i++) {
    const c = val.charCodeAt(i);
    if (c === 9 || c === 10 || c === 13 || c >= 32) {
      cleaned += val[i];
    }
  }
  return cleaned
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colIndexToLetter(index: number): string {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function buildSheetXml(sheet: ExcelSheet): string {
  const colsXml = (sheet.colWidths || sheet.headers.map(() => 20))
    .map(
      (w, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`
    )
    .join("");

  const renderRow = (cells: CellValue[], rowNum: number, isHeader: boolean) => {
    const style = isHeader ? ' s="1"' : ' s="0"';
    const cellXml = cells
      .map((raw, cIdx) => {
        const ref = `${colIndexToLetter(cIdx)}${rowNum}`;
        if (raw === null || raw === undefined || raw === "") {
          return `<c r="${ref}"${style} t="inlineStr"><is><t></t></is></c>`;
        }
        if (typeof raw === "number" && Number.isFinite(raw)) {
          return `<c r="${ref}"${style} t="n"><v>${raw}</v></c>`;
        }
        const text = sanitizeXmlText(String(raw));
        return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
      })
      .join("");
    return `<row r="${rowNum}">${cellXml}</row>`;
  };

  const rowsXml = [
    renderRow(sheet.headers, 1, true),
    ...sheet.rows.map((r, i) => renderRow(r, i + 2, false)),
  ].join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
}

// CRC32 table for ZIP
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createZip(files: { name: string; content: string }[]): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const dataBytes = enc.encode(file.content);
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + endRecord.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(endRecord, pos);
  return out;
}

export function buildXlsxBytes(sheets: ExcelSheet[]): Uint8Array {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join("\n  ")}
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${sheets
      .map(
        (s, i) =>
          `<sheet name="${sanitizeXmlText(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
      )
      .join("\n    ")}
  </sheets>
</workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join("\n  ")}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/></patternFill></fill>
  </fills>
  <borders count="1">
    <border><left/><right/><top/><bottom/><diagonal/></border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`;

  const files = [
    { name: "[Content_Types].xml", content: contentTypes },
    { name: "_rels/.rels", content: rootRels },
    { name: "xl/workbook.xml", content: workbookXml },
    { name: "xl/_rels/workbook.xml.rels", content: workbookRels },
    { name: "xl/styles.xml", content: stylesXml },
    ...sheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      content: buildSheetXml(s),
    })),
  ];

  return createZip(files);
}

const SECTION_LABELS: Record<string, string> = {
  featured: "Nổi bật hôm nay",
  latest: "Mới Cập Nhật",
  recommended: "Đề Xuất",
  "huyen-huyen": "Huyền Huyễn",
  "co-trang": "Cổ Trang",
};

export function exportCatalogToExcel(
  catalog: Series[],
  categories: CategoryItem[],
  originUrl = ""
) {
  const baseUrl = originUrl.replace(/\/$/, "");

  const seriesRows: CellValue[][] = catalog.map((s, idx) => [
    idx + 1,
    s.id,
    s.title,
    s.slug,
    s.category,
    SECTION_LABELS[s.section] || s.section,
    s.status || "Đang chiếu",
    s.episodes.length,
    s.latestEpisodeLabel || "",
    Number(s.views) || 0,
    Number(s.rating) || 0,
    baseUrl ? `${baseUrl}/watch/${s.slug}` : `/watch/${s.slug}`,
    s.posterUrl || "",
    s.bannerUrl || "",
    s.description || "",
    s.updatedAt || "",
  ]);

  const episodeRows: CellValue[][] = [];
  let epIndex = 1;
  for (const s of catalog) {
    for (const ep of s.episodes) {
      episodeRows.push([
        epIndex++,
        s.id,
        s.title,
        s.category,
        ep.episodeNumber,
        ep.title,
        ep.id,
        ep.rumbleId,
        ep.watchUrl || "",
        ep.embedUrl || "",
        Number(ep.views) || 0,
        Number(ep.durationSec) || 0,
        baseUrl ? `${baseUrl}/watch/${s.slug}` : `/watch/${s.slug}`,
        ep.addedAt || "",
      ]);
    }
  }

  const categoryRows: CellValue[][] = categories.map((c, idx) => [
    idx + 1,
    c.id,
    c.name,
    c.slug,
    catalog.filter((s) => s.category === c.name).length,
  ]);

  const bytes = buildXlsxBytes([
    {
      name: "Danh sach phim",
      headers: [
        "STT",
        "ID Phim",
        "Tên phim",
        "Slug",
        "Thể loại",
        "Mục hiển thị",
        "Tình trạng",
        "Số tập",
        "Tập mới nhất",
        "Tổng lượt xem",
        "Điểm đánh giá",
        "Link trang phim",
        "Link Poster",
        "Link Banner",
        "Mô tả",
        "Ngày cập nhật",
      ],
      rows: seriesRows,
      colWidths: [6, 18, 32, 26, 16, 18, 14, 10, 14, 15, 14, 38, 42, 42, 45, 24],
    },
    {
      name: "Danh sach tap",
      headers: [
        "STT",
        "ID Phim",
        "Tên phim",
        "Thể loại",
        "Tập số",
        "Tên tập",
        "ID Tập",
        "Rumble ID",
        "Link xem Rumble",
        "Link nhúng Embed",
        "Lượt xem tập",
        "Thời lượng (giây)",
        "Link trang phim",
        "Ngày thêm",
      ],
      rows: episodeRows,
      colWidths: [6, 18, 28, 16, 10, 26, 18, 14, 42, 38, 14, 16, 36, 24],
    },
    {
      name: "Danh muc",
      headers: ["STT", "ID Danh mục", "Tên danh mục", "Slug", "Số lượng phim"],
      rows: categoryRows,
      colWidths: [6, 18, 24, 22, 16],
    },
  ]);

  const blob = new Blob([new Uint8Array(bytes)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `thich-phim-du-lieu-${dateStr}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
