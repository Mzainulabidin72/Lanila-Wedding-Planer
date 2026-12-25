import { unzipSync } from "fflate";
import * as XLSX from "@e965/xlsx";
import { describe, expect, it } from "vitest";
import {
  assessImportRows,
  buildImportRows,
  createGuestCsv,
  createGuestXlsx,
  detectHeaderRow,
  normalizeRsvp,
  suggestColumnMapping,
  type SpreadsheetRows,
} from "./guest-spreadsheet";
import { parseGuestWorkbook } from "./guest-spreadsheet-reader";
import type { Guest } from "./types";

describe("pemetaan spreadsheet tamu", () => {
  it("mendeteksi baris header setelah baris kosong dan menyarankan kolom Indonesia/Inggris", () => {
    const rows: SpreadsheetRows = [
      ["Daftar undangan"],
      [],
      ["WhatsApp Number", "Pax", "Guest Name", "Category", "RSVP Status", "Alamat Undangan", "Remarks", "Extra"],
      ["081234567890", 2, "Dewi Larasati", "Friends", "Confirmed", "Bandung", "Alergi kacang", "abaikan"],
    ];
    const detected = detectHeaderRow(rows);
    expect(detected).toEqual({ rowIndex: 2, detected: true });
    const mapping = suggestColumnMapping(rows[detected.rowIndex].map(String));
    expect(mapping).toEqual({ name: 2, category: 3, phone: 0, pax: 1, rsvp: 4, address: 5, notes: 6 });
    expect(buildImportRows(rows, detected.rowIndex, mapping)[0].values).toEqual({
      name: "Dewi Larasati",
      category: "Friends",
      phone: "081234567890",
      pax: "2",
      rsvp: "hadir",
      address: "Bandung",
      notes: "Alergi kacang",
    });
  });

  it("tidak menebak header atau kolom nama yang ambigu dan tetap mengizinkan pemetaan manual", () => {
    const rows: SpreadsheetRows = [["ID", "Recipient"], ["G-1", "Nia"]];
    expect(detectHeaderRow(rows).detected).toBe(false);
    expect(detectHeaderRow([["Name of bride"], ["Dewi"]]).detected).toBe(false);
    expect(suggestColumnMapping(["Name", "Guest Name"]).name).toBeUndefined();
    expect(suggestColumnMapping(["Phone", "Mobile"]).phone).toBeUndefined();
    const preview = buildImportRows(rows, 0, { name: 1, pax: 0 });
    expect(preview[0].values.name).toBe("Nia");
    expect(preview[0].values.pax).toBe("G-1");
  });

  it("menormalkan variasi status umum dan membiarkan nilai tidak dikenal untuk koreksi pengguna", () => {
    expect(normalizeRsvp("Hadir")).toBe("hadir");
    expect(normalizeRsvp("Will attend")).toBe("hadir");
    expect(normalizeRsvp("Tidak Hadir")).toBe("tidak_hadir");
    expect(normalizeRsvp("Declined")).toBe("tidak_hadir");
    expect(normalizeRsvp("Menunggu Konfirmasi")).toBe("belum");
    expect(normalizeRsvp("Maybe")).toBe("belum");
    expect(normalizeRsvp("Mungkin datang")).toBeNull();
    expect(normalizeRsvp("")).toBe("belum");
  });

  it("mendeteksi duplikat dengan nama persis dan kontak tanpa menggabungkan nama yang mirip", () => {
    const existing: Guest[] = [
      { id: "g1", workspaceId: "w1", name: "Budi Santoso", category: "Teman", phone: "081234567890", pax: 2, rsvp: "belum" },
    ];
    const rows = buildImportRows(
      [
        ["Nama Tamu", "No HP", "Jumlah"],
        ["Budi Santoso", "0812-3456-7890", "2"],
        ["Budi Santoso", "089876543210", "1"],
        ["Budi Santosa", "081234567890", "1"],
        ["Budi Santosa", "081234567890", "1"],
      ],
      0,
      { name: 0, phone: 1, pax: 2 }
    );
    const assessed = assessImportRows(rows, existing);
    expect(assessed.map((row) => row.duplicate?.kind ?? null)).toEqual(["existing", null, null, "file"]);

    const repeated = assessImportRows(
      buildImportRows(
        [["Nama Tamu", "No HP", "Jumlah"], ["Budi Santoso", "081234567890", "2"], ["Budi Santoso", "081234567890", "2"]],
        0,
        { name: 0, phone: 1, pax: 2 }
      ),
      existing
    );
    expect(repeated.map((row) => row.duplicate?.kind ?? null)).toEqual(["existing", "file"]);
  });

  it("membaca beberapa template XLSX, XLS, dan CSV dengan nama sheet dan urutan kolom berbeda", () => {
    const xlsx = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(xlsx, XLSX.utils.aoa_to_sheet([["Informasi lain"]]), "Info");
    const generatedSheet = XLSX.utils.aoa_to_sheet([
      ["Data Tamu"],
      [],
      ["Guest Name", "Phone", "Guests", "Attendance", "Extra"],
      ["Rina", "081234567890", 2, "Yes", "abaikan"],
    ]);
    XLSX.utils.book_append_sheet(xlsx, generatedSheet, "Guests");
    const xlsxBytes = XLSX.write(xlsx, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
    const parsedXlsx = parseGuestWorkbook(xlsxBytes);
    expect(parsedXlsx.map((sheet) => sheet.name)).toEqual(["Info", "Guests"]);
    const detected = detectHeaderRow(parsedXlsx[1].rows);
    expect(detected).toEqual({ rowIndex: 2, detected: true });
    expect(buildImportRows(parsedXlsx[1].rows, detected.rowIndex, suggestColumnMapping(parsedXlsx[1].rows[2].map(String)))[0].values).toMatchObject({
      name: "Rina",
      phone: "081234567890",
      pax: "2",
      rsvp: "hadir",
    });

    const xls = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      xls,
      XLSX.utils.aoa_to_sheet([["Jumlah Tamu", "Kategori", "Nama Tamu", "No HP"], [3, "Keluarga", "Sari", "081111111111"]]),
      "Undangan"
    );
    const xlsBytes = XLSX.write(xls, { bookType: "xls", type: "array" }) as ArrayBuffer;
    const parsedXls = parseGuestWorkbook(xlsBytes)[0];
    const xlsMap = suggestColumnMapping(parsedXls.rows[0].map(String));
    expect(buildImportRows(parsedXls.rows, 0, xlsMap)[0].values).toMatchObject({ name: "Sari", category: "Keluarga", phone: "081111111111", pax: "3" });

    const csv = new TextEncoder().encode('\uFEFF"WhatsApp","Penerima","Pax","Alamat"\r\n"081222222222","Dewi, Laras","1","Jakarta"');
    const csvBuffer = new ArrayBuffer(csv.byteLength);
    new Uint8Array(csvBuffer).set(csv);
    const parsedCsv = parseGuestWorkbook(csvBuffer)[0];
    const csvMap = suggestColumnMapping(parsedCsv.rows[0].map(String));
    expect(buildImportRows(parsedCsv.rows, 0, csvMap)[0].values).toMatchObject({
      name: "Dewi, Laras",
      phone: "081222222222",
      pax: "1",
      address: "Jakarta",
    });
  });
});

describe("ekspor spreadsheet tamu", () => {
  const guests = [{
    name: "Rina & Dimas",
    category: "Keluarga",
    phone: "081234567890",
    pax: 2,
    rsvp: "Hadir",
    address: "Jl. Mawar, No. 2",
    notes: 'Catatan "khusus"',
  }];

  it("menghasilkan CSV UTF-8 yang mempertahankan karakter dan mengutip koma/tanda kutip", () => {
    const csv = createGuestCsv(guests);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('"Rina & Dimas"');
    expect(csv).toContain('"Jl. Mawar, No. 2"');
    expect(csv).toContain('"Catatan ""khusus"""');
  });

  it("membuat XLSX yang dapat dibaca, menyimpan nomor sebagai teks dan menyertakan format tabel", () => {
    const bytes = createGuestXlsx(guests);
    const workbook = XLSX.read(bytes, { type: "array" });
    expect(workbook.SheetNames).toEqual(["Daftar Tamu"]);
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets["Daftar Tamu"], { header: 1, raw: false });
    expect(rows[0]).toEqual(["Nama Tamu", "Kelompok / Kategori", "Nomor Telepon", "Jumlah Orang", "Status Kehadiran", "Alamat", "Catatan"]);
    expect(rows[1]).toContain("081234567890");

    const files = unzipSync(bytes);
    const sheet = new TextDecoder().decode(files["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain('state="frozen"');
    expect(sheet).toContain('<autoFilter ref="A1:G2"/>');
    expect(sheet).toContain('r="C2" t="inlineStr"');
    expect(sheet).toContain('s="1" t="inlineStr"');
    expect(sheet).toContain("Rina &amp; Dimas");
  });
});
