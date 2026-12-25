import { zipSync } from "fflate";
import type { Guest, RsvpStatus } from "./types";
import { normalizeName, validateGuestInput, type RawGuestInput } from "./guests";

export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 10_000;
export const MAX_IMPORT_COLUMNS = 100;
export const MAX_HEADER_SCAN_ROWS = 100;

export type GuestImportField = "name" | "category" | "phone" | "pax" | "rsvp" | "address" | "notes";
export type GuestColumnMapping = Partial<Record<GuestImportField, number>>;
export type SpreadsheetCell = string | number | boolean | null;
export type SpreadsheetRows = SpreadsheetCell[][];

export const GUEST_IMPORT_FIELDS: { key: GuestImportField; label: string }[] = [
  { key: "name", label: "Nama" },
  { key: "category", label: "Kelompok" },
  { key: "phone", label: "Kontak" },
  { key: "pax", label: "Jumlah Orang" },
  { key: "rsvp", label: "Status" },
  { key: "address", label: "Alamat" },
  { key: "notes", label: "Catatan" },
];

const HEADER_ALIASES: Record<GuestImportField, string[]> = {
  name: ["nama", "nama tamu", "nama tamu undangan", "nama lengkap", "guest name", "guest full name", "full name", "name", "name of guest", "penerima", "nama undangan", "invitee"],
  category: ["kelompok", "kategori", "category", "group", "group category", "relationship", "hubungan"],
  phone: ["kontak", "contact", "contact number", "no hp", "nomor hp", "nomor telepon", "no telepon", "telepon", "handphone", "whatsapp", "whatsapp number", "nomor whatsapp", "wa", "hp", "phone", "phone number", "mobile", "mobile number", "telephone"],
  pax: ["jumlah orang", "jumlah tamu", "jumlah pax", "jumlah", "pax", "guests", "guest count", "total tamu", "total guests", "number of guests", "number of people", "headcount"],
  rsvp: ["status", "rsvp", "rsvp status", "kehadiran", "status kehadiran", "attendance", "attendance status", "confirmation", "konfirmasi", "status konfirmasi"],
  address: ["alamat", "alamat undangan", "address", "mailing address"],
  notes: ["catatan", "keterangan", "notes", "remarks", "note", "description"],
};

export interface HeaderDetection {
  rowIndex: number;
  detected: boolean;
}

export interface ImportPreviewRow {
  rowNumber: number;
  values: RawGuestInput;
  empty: boolean;
}

export interface AssessedImportRow extends ImportPreviewRow {
  issues: string[];
  duplicate: { kind: "existing" | "file" | "ambiguous"; guestId?: string } | null;
}

export function normalizeHeader(value: SpreadsheetCell | undefined): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function headerScore(header: string, aliases: string[]): number {
  return aliases.includes(header) ? 10 : 0;
}

export function detectHeaderRow(rows: SpreadsheetRows): HeaderDetection {
  const candidates = rows.slice(0, MAX_HEADER_SCAN_ROWS).map((row, rowIndex) => {
    const nameScore = Math.max(...row.map((cell) => headerScore(normalizeHeader(cell), HEADER_ALIASES.name)), 0);
    const recognized = row.reduce<number>(
      (count, cell) => count + (Object.values(HEADER_ALIASES).some((aliases) => headerScore(normalizeHeader(cell), aliases) > 0) ? 1 : 0),
      0
    );
    const filled = row.filter((cell) => String(cell ?? "").trim() !== "").length;
    return { rowIndex, score: nameScore * 100 + recognized * 10 + filled, filled };
  });
  const detected = candidates.find((candidate) => candidate.score >= 100);
  if (detected) return { rowIndex: detected.rowIndex, detected: true };
  let fallbackIndex = 0;
  let mostFilled = -1;
  for (const candidate of candidates) {
    if (candidate.filled > mostFilled) {
      fallbackIndex = candidate.rowIndex;
      mostFilled = candidate.filled;
    }
  }
  return { rowIndex: fallbackIndex, detected: false };
}

export function suggestColumnMapping(headers: string[]): GuestColumnMapping {
  const scores = headers.map((header) => normalizeHeader(header));
  const suggestions: GuestColumnMapping = {};
  const chosenColumns = new Set<number>();
  const candidates: { field: GuestImportField; index: number; score: number }[] = [];

  for (const { key } of GUEST_IMPORT_FIELDS) {
    const ranked = scores.map((header, index) => ({ index, score: headerScore(header, HEADER_ALIASES[key]) })).filter((candidate) => candidate.score > 0);
    if (ranked.length === 1) candidates.push({ field: key, ...ranked[0] });
  }

  const assignmentCounts = new Map<number, number>();
  for (const candidate of candidates) assignmentCounts.set(candidate.index, (assignmentCounts.get(candidate.index) ?? 0) + 1);
  for (const candidate of candidates) {
    if (assignmentCounts.get(candidate.index) === 1 && !chosenColumns.has(candidate.index)) {
      suggestions[candidate.field] = candidate.index;
      chosenColumns.add(candidate.index);
    }
  }
  return suggestions;
}

export function formatCell(value: SpreadsheetCell | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function valueAt(row: SpreadsheetCell[], column: number | undefined): string {
  return column === undefined ? "" : formatCell(row[column]);
}

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function normalizeRsvp(value: string): RsvpStatus | null {
  const status = normalizeHeader(value);
  if (!status) return "belum";
  if (["hadir", "akan hadir", "yes", "confirmed", "attending", "present", "berkenan hadir", "will attend", "going"].includes(status)) return "hadir";
  if (["tidak hadir", "tidak bisa hadir", "tidak dapat hadir", "no", "declined", "not attending", "unable to attend"].includes(status)) return "tidak_hadir";
  if (["belum", "belum konfirmasi", "menunggu", "menunggu konfirmasi", "pending", "maybe", "unknown", "belum menjawab", "not sure", "undecided"].includes(status)) return "belum";
  return null;
}

function normalizedPax(value: string): string {
  const match = value.trim().match(/^(\d+)(?:[.,]0+)?(?:\s*(?:orang|pax|guests?))?$/i);
  return match?.[1] ?? value;
}

export function buildImportRows(
  rows: SpreadsheetRows,
  headerRow: number,
  mapping: GuestColumnMapping
): ImportPreviewRow[] {
  return rows.slice(headerRow + 1).map((row, index) => {
    const empty = row.every((cell) => formatCell(cell) === "");
    const sourceStatus = valueAt(row, mapping.rsvp);
    const status = mapping.rsvp === undefined || !sourceStatus ? "belum" : normalizeRsvp(sourceStatus);
    return {
      rowNumber: headerRow + index + 2,
      empty,
      values: {
        name: valueAt(row, mapping.name),
        category: mapping.category === undefined ? "Lainnya" : valueAt(row, mapping.category) || "Lainnya",
        phone: valueAt(row, mapping.phone),
        pax: normalizedPax(valueAt(row, mapping.pax)),
        rsvp: status ?? sourceStatus,
        address: valueAt(row, mapping.address),
        notes: valueAt(row, mapping.notes),
      },
    };
  });
}

export function assessImportRows(rows: ImportPreviewRow[], existing: Guest[]): AssessedImportRow[] {
  const existingByName = new Map<string, Guest[]>();
  const existingByNamePhone = new Map<string, Guest[]>();
  const existingWithoutPhone = new Map<string, Guest[]>();
  const addToIndex = <T,>(index: Map<string, T[]>, key: string, item: T) => {
    const items = index.get(key);
    if (items) items.push(item);
    else index.set(key, [item]);
  };
  for (const guest of existing) {
    const name = normalizeName(guest.name);
    if (!name) continue;
    addToIndex(existingByName, name, guest);
    const phone = normalizePhone(guest.phone ?? "");
    if (phone) addToIndex(existingByNamePhone, `${name}\u0000${phone}`, guest);
    else addToIndex(existingWithoutPhone, name, guest);
  }
  const fileByName = new Set<string>();
  const fileByNamePhone = new Set<string>();
  const fileWithoutPhone = new Set<string>();

  return rows.map((row) => {
    if (row.empty) return { ...row, issues: ["Baris kosong"], duplicate: null };
    const { errors } = validateGuestInput(row.values, []);
    const issues = Object.values(errors).filter((error): error is string => Boolean(error));
    const name = normalizeName(row.values.name);
    const phone = normalizePhone(row.values.phone);
    const key = `${name}\u0000${phone}`;
    const exactPhoneMatches = phone ? existingByNamePhone.get(key) ?? [] : [];
    const missingPhoneMatches = phone ? existingWithoutPhone.get(name) ?? [] : [];
    const existingMatches = phone ? exactPhoneMatches.length + missingPhoneMatches.length : (existingByName.get(name) ?? []).length;
    const earlierFileRows = phone
      ? fileByNamePhone.has(key) || fileWithoutPhone.has(name)
      : fileByName.has(name);
    let duplicate: AssessedImportRow["duplicate"] = null;
    if (earlierFileRows) duplicate = { kind: "file" };
    else if (existingMatches > 1) duplicate = { kind: "ambiguous" };
    else if (existingMatches === 1) {
      const match = phone ? exactPhoneMatches[0] ?? missingPhoneMatches[0] : existingByName.get(name)?.[0];
      if (match) duplicate = { kind: "existing", guestId: match.id };
    }
    if (name) {
      fileByName.add(name);
      if (phone) fileByNamePhone.add(key);
      else fileWithoutPhone.add(name);
    }
    return { ...row, issues, duplicate };
  });
}

function xmlEscape(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function columnName(index: number): string {
  let value = index + 1;
  let name = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

export interface GuestExportRow {
  name: string;
  category: string;
  phone: string;
  pax: number;
  rsvp: string;
  address: string;
  notes: string;
}

const EXPORT_HEADERS = ["Nama Tamu", "Kelompok / Kategori", "Nomor Telepon", "Jumlah Orang", "Status Kehadiran", "Alamat", "Catatan"];

export function createGuestCsv(rows: GuestExportRow[]): string {
  const values = [EXPORT_HEADERS, ...rows.map((guest) => [guest.name, guest.category, guest.phone, String(guest.pax), guest.rsvp, guest.address, guest.notes])];
  const csv = values.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\r\n");
  return `\uFEFF${csv}`;
}

export function createGuestXlsx(rows: GuestExportRow[], sheetName = "Daftar Tamu"): Uint8Array {
  const allRows: (string | number)[][] = [
    EXPORT_HEADERS,
    ...rows.map((guest) => [guest.name, guest.category, guest.phone, guest.pax, guest.rsvp, guest.address, guest.notes]),
  ];
  const lastRow = Math.max(1, allRows.length);
  const lastColumn = columnName(EXPORT_HEADERS.length - 1);
  const sheetRows = allRows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, columnIndex) => {
          const reference = `${columnName(columnIndex)}${rowIndex + 1}`;
          if (typeof value === "number" && Number.isFinite(value)) return `<c r="${reference}" t="n"><v>${value}</v></c>`;
          return `<c r="${reference}"${rowIndex === 0 ? ' s="1"' : ""} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(String(value))}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join("");
  const widths = [28, 22, 20, 16, 26, 36, 36];
  const columns = widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("");
  const safeName = xmlEscape(sheetName.slice(0, 31) || "Daftar Tamu");
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": new TextEncoder().encode(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'
    ),
    "_rels/.rels": new TextEncoder().encode(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
    ),
    "xl/workbook.xml": new TextEncoder().encode(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${safeName}" sheetId="1" r:id="rId1"/></sheets></workbook>`
    ),
    "xl/_rels/workbook.xml.rels": new TextEncoder().encode(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'
    ),
    "xl/styles.xml": new TextEncoder().encode(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
    ),
    "xl/worksheets/sheet1.xml": new TextEncoder().encode(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${lastColumn}${lastRow}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${columns}</cols><sheetData>${sheetRows}</sheetData><autoFilter ref="A1:${lastColumn}${lastRow}"/></worksheet>`
    ),
  };
  return zipSync(files, { level: 6 });
}
