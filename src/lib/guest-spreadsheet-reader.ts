import * as XLSX from "@e965/xlsx";
import {
  MAX_IMPORT_COLUMNS,
  MAX_IMPORT_ROWS,
  MAX_HEADER_SCAN_ROWS,
  type SpreadsheetCell,
  type SpreadsheetRows,
} from "./guest-spreadsheet";

export interface ParsedGuestWorkbookSheet {
  name: string;
  rows: SpreadsheetRows;
}

export function parseGuestWorkbook(data: ArrayBuffer): ParsedGuestWorkbookSheet[] {
  const workbook = XLSX.read(data, { type: "array", cellDates: false, raw: false, WTF: true });
  const sheets: ParsedGuestWorkbookSheet[] = [];
  let totalCells = 0;
  for (const name of workbook.SheetNames) {
    const worksheet = workbook.Sheets[name];
    const reference = worksheet?.["!ref"];
    if (!worksheet || !reference) {
      sheets.push({ name, rows: [] });
      continue;
    }
    const range = XLSX.utils.decode_range(reference);
    const rowCount = range.e.r + 1;
    const columnCount = range.e.c + 1;
    if (rowCount > MAX_IMPORT_ROWS + MAX_HEADER_SCAN_ROWS) throw new Error(`Lembar "${name}" melebihi batas ${MAX_IMPORT_ROWS.toLocaleString("id")} baris.`);
    if (columnCount > MAX_IMPORT_COLUMNS) throw new Error(`Lembar "${name}" melebihi batas ${MAX_IMPORT_COLUMNS} kolom.`);
    totalCells += rowCount * columnCount;
    if (totalCells > 500_000) throw new Error("File terlalu besar untuk diproses dengan aman. Kurangi jumlah baris atau kolom.");
    const rows = XLSX.utils.sheet_to_json<SpreadsheetCell[]>(worksheet, {
      header: 1,
      defval: "",
      blankrows: true,
      raw: false,
    });
    sheets.push({ name, rows });
  }
  return sheets;
}
