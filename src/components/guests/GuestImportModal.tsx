import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, Check, Download, FileSpreadsheet, Upload, X } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { guestErrorMessage, RSVP_LABEL, RSVP_STATUSES, type RawGuestInput } from "@/lib/guests";
import {
  assessImportRows,
  buildImportRows,
  createGuestXlsx,
  detectHeaderRow,
  formatCell,
  GUEST_IMPORT_FIELDS,
  MAX_IMPORT_FILE_BYTES,
  MAX_HEADER_SCAN_ROWS,
  suggestColumnMapping,
  type AssessedImportRow,
  type GuestColumnMapping,
  type GuestImportField,
  type SpreadsheetRows,
} from "@/lib/guest-spreadsheet";
import type { Guest } from "@/lib/types";
import type { GuestBatchResult } from "@/lib/store";

type ImportStep = "upload" | "mapping" | "preview" | "confirm";
type DuplicateMode = "skip" | "update" | "new";

interface Props {
  guests: Guest[];
  onClose: () => void;
  onImport: (entries: { raw: RawGuestInput; updateId?: string }[]) => GuestBatchResult;
  onSuccess: (added: number, updated: number) => void;
}

interface ParsedWorkbook {
  name: string;
  rows: SpreadsheetRows;
}

const INPUT =
  "h-9 min-w-24 rounded-md border border-surface-border bg-white px-2 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand";

function columnLabel(index: number): string {
  let value = index + 1;
  let label = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    value = Math.floor((value - 1) / 26);
  }
  return label;
}

function ImportSummary({ rows, excluded, duplicateMode }: { rows: AssessedImportRow[]; excluded: Set<number>; duplicateMode: DuplicateMode }) {
  const nonEmpty = rows.filter((row) => !row.empty);
  const invalid = nonEmpty.filter((row) => row.issues.length > 0).length;
  const duplicates = nonEmpty.filter((row) => row.duplicate !== null).length;
  const ready = nonEmpty.filter((row) => row.issues.length === 0 && !excluded.has(row.rowNumber));
  const updates = duplicateMode === "update" ? ready.filter((row) => row.duplicate?.kind === "existing").length : 0;
  const skippedDuplicates =
    duplicateMode === "skip"
      ? ready.filter((row) => row.duplicate !== null).length
      : duplicateMode === "update"
        ? ready.filter((row) => row.duplicate?.kind === "file" || row.duplicate?.kind === "ambiguous").length
        : 0;
  return {
    total: rows.length,
    valid: nonEmpty.length - invalid,
    invalid,
    duplicates,
    review: nonEmpty.filter((row) => row.issues.length > 0 || row.duplicate?.kind === "ambiguous").length,
    added: ready.length - updates - skippedDuplicates,
    updated: updates,
    skipped: rows.filter((row) => row.empty || row.issues.length > 0 || excluded.has(row.rowNumber)).length + skippedDuplicates,
  };
}

function getImportEntries(rows: AssessedImportRow[], excluded: Set<number>, mode: DuplicateMode, guests: Guest[], mapping: GuestColumnMapping) {
  const guestById = new Map(guests.map((guest) => [guest.id, guest]));
  return rows.flatMap((row) => {
    if (row.empty || row.issues.length > 0 || excluded.has(row.rowNumber)) return [];
    if (row.duplicate) {
      if (mode === "skip" || row.duplicate.kind !== "existing" && mode === "update") return [];
      if (mode === "update" && !row.duplicate.guestId) return [];
      const existing = mode === "update" && row.duplicate.guestId ? guestById.get(row.duplicate.guestId) : undefined;
      const raw = existing
        ? {
            ...row.values,
            category: mapping.category === undefined ? existing.category : row.values.category,
            phone: mapping.phone === undefined ? existing.phone ?? "" : row.values.phone,
            rsvp: mapping.rsvp === undefined ? existing.rsvp : row.values.rsvp,
            address: mapping.address === undefined ? existing.address ?? "" : row.values.address,
            notes: mapping.notes === undefined ? existing.notes ?? "" : row.values.notes,
          }
        : row.values;
      return [{ raw, ...(mode === "update" ? { updateId: row.duplicate.guestId } : {}) }];
    }
    return [{ raw: row.values }];
  });
}

export function GuestImportModal({ guests, onClose, onImport, onSuccess }: Props) {
  const [step, setStep] = useState<ImportStep>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [sheets, setSheets] = useState<ParsedWorkbook[]>([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [headerRow, setHeaderRow] = useState(0);
  const [headerDetected, setHeaderDetected] = useState(false);
  const [mapping, setMapping] = useState<GuestColumnMapping>({});
  const [edits, setEdits] = useState<Record<number, Partial<RawGuestInput>>>({});
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [duplicateMode, setDuplicateMode] = useState<DuplicateMode>("skip");
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [page, setPage] = useState(0);
  const workerRef = useRef<Worker | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => workerRef.current?.terminate(), []);

  const selectedSheet = sheets[sheetIndex];
  const headers = selectedSheet?.rows[headerRow] ?? [];
  const columnCount = selectedSheet ? Math.max(0, ...selectedSheet.rows.slice(headerRow).map((row) => row.length)) : 0;
  const assessed = useMemo(() => {
    if (!selectedSheet) return [];
    const sourceRows = buildImportRows(selectedSheet.rows, headerRow, mapping).map((row) => ({
      ...row,
      values: { ...row.values, ...edits[row.rowNumber] },
    }));
    return assessImportRows(sourceRows, guests);
  }, [selectedSheet, headerRow, mapping, edits, guests]);
  const summary = useMemo(() => ImportSummary({ rows: assessed, excluded, duplicateMode }), [assessed, excluded, duplicateMode]);
  const rowsPerPage = 100;
  const pageCount = Math.max(1, Math.ceil(assessed.length / rowsPerPage));
  const pageRows = assessed.slice(page * rowsPerPage, (page + 1) * rowsPerPage);
  const importEntries = useMemo(() => getImportEntries(assessed, excluded, duplicateMode, guests, mapping), [assessed, excluded, duplicateMode, guests, mapping]);

  function clearWorkbook() {
    workerRef.current?.terminate();
    workerRef.current = null;
    setFile(null);
    setSheets([]);
    setSheetIndex(0);
    setHeaderRow(0);
    setMapping({});
    setEdits({});
    setExcluded(new Set());
    setStep("upload");
    setError("");
  }

  async function readFile(nextFile: File | undefined) {
    if (!nextFile || workerRef.current) return;
    setError("");
    const extension = nextFile.name.split(".").pop()?.toLowerCase();
    if (!extension || !["xlsx", "xls", "csv"].includes(extension)) {
      setError("Format file tidak didukung. Pilih file .xlsx, .xls, atau .csv.");
      return;
    }
    if (nextFile.size === 0) {
      setError("File kosong. Pilih file spreadsheet yang berisi data.");
      return;
    }
    if (nextFile.size > MAX_IMPORT_FILE_BYTES) {
      setError("Ukuran file maksimal 10 MB.");
      return;
    }
    setFile(nextFile);
    setLoading(true);
    let worker: Worker;
    try {
      worker = new Worker(new URL("../../lib/guest-spreadsheet.worker.ts", import.meta.url), { type: "module" });
    } catch {
      setLoading(false);
      setError("Tidak dapat memulai pembacaan file. Muat ulang halaman lalu coba lagi.");
      return;
    }
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<{ ok: boolean; sheets?: ParsedWorkbook[]; error?: string }>) => {
      setLoading(false);
      worker.terminate();
      workerRef.current = null;
      if (!event.data.ok || !event.data.sheets?.length) {
        setError(event.data.error || "File tidak memiliki lembar kerja yang bisa dibaca.");
        return;
      }
      setSheets(event.data.sheets);
      setSheetIndex(0);
      configureSheet(event.data.sheets[0]);
      setStep("mapping");
    };
    worker.onerror = () => {
      setLoading(false);
      worker.terminate();
      workerRef.current = null;
      setError("File rusak atau tidak dapat dibaca. Periksa file lalu coba lagi.");
    };
    try {
      const buffer = await nextFile.arrayBuffer();
      worker.postMessage(buffer, [buffer]);
    } catch {
      setLoading(false);
      worker.terminate();
      workerRef.current = null;
      setError("File tidak dapat dibuka. Pilih file lain atau simpan ulang spreadsheet.");
    }
  }

  function configureSheet(sheet: ParsedWorkbook, index = 0) {
    const detection = detectHeaderRow(sheet.rows);
    const header = sheet.rows[detection.rowIndex] ?? [];
    setSheetIndex(index);
    setHeaderRow(detection.rowIndex);
    setHeaderDetected(detection.detected);
    setMapping(suggestColumnMapping(header.map((cell) => formatCell(cell))));
    setEdits({});
    setExcluded(new Set());
    setPage(0);
    setError("");
  }

  function changeHeaderRow(index: number) {
    const row = selectedSheet?.rows[index] ?? [];
    setHeaderRow(index);
    setHeaderDetected(detectHeaderRow(selectedSheet?.rows ?? []).rowIndex === index);
    setMapping(suggestColumnMapping(row.map((cell) => formatCell(cell))));
    setEdits({});
    setExcluded(new Set());
  }

  function updateMapping(column: number, field: string) {
    setMapping((current) => {
      const next = { ...current };
      for (const mappedField of Object.keys(next) as GuestImportField[]) if (next[mappedField] === column) delete next[mappedField];
      if (field) next[field as GuestImportField] = column;
      return next;
    });
    setEdits({});
  }

  function showPreview() {
    const rows = assessImportRows(buildImportRows(selectedSheet?.rows ?? [], headerRow, mapping), guests);
    setExcluded(new Set(rows.filter((row) => row.empty).map((row) => row.rowNumber)));
    setPage(0);
    setStep("preview");
  }

  function editRow(rowNumber: number, field: keyof RawGuestInput, value: string) {
    setEdits((current) => ({ ...current, [rowNumber]: { ...current[rowNumber], [field]: value } }));
  }

  function excludeRow(rowNumber: number, shouldExclude: boolean) {
    setExcluded((current) => {
      const next = new Set(current);
      if (shouldExclude) next.add(rowNumber);
      else next.delete(rowNumber);
      return next;
    });
  }

  function downloadTemplate() {
    const bytes = createGuestXlsx([], "Template Tamu");
    const buffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buffer).set(bytes);
    const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "Template-Impor-Tamu-Lanila.xlsx";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function commitImport() {
    setSaving(true);
    setError("");
    window.setTimeout(() => {
      try {
        const result = onImport(importEntries);
        if (!result.ok) {
          setError(guestErrorMessage(result.error));
          setSaving(false);
          return;
        }
        onSuccess(result.added, result.updated);
      } catch {
        setError("Impor gagal disimpan. Data sebelumnya tetap tidak berubah.");
        setSaving(false);
      }
    }, 0);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void readFile(event.dataTransfer.files[0]);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    void readFile(event.target.files?.[0]);
    event.target.value = "";
  }

  const title = step === "upload" ? "Impor Tamu" : step === "mapping" ? "Pilih kolom" : step === "preview" ? "Pratinjau impor" : "Konfirmasi impor";

  return (
    <Modal open onClose={onClose} title={title} size="xl">
      <div className="mb-5 grid grid-cols-4 gap-2" aria-label="Tahapan impor">
        {["Pilih file", "Pemetaan", "Pratinjau", "Konfirmasi"].map((label, index) => {
          const activeIndex = ["upload", "mapping", "preview", "confirm"].indexOf(step);
          const active = activeIndex >= index;
          return (
            <div key={label} className={`rounded-md px-2 py-1.5 text-center text-xs ${active ? "bg-blush-50 font-medium text-blush-700" : "bg-surface-muted text-ink-soft"}`}>
              {index + 1}. {label}
            </div>
          );
        })}
      </div>

      {step === "upload" ? (
        <div className="space-y-4">
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`rounded-lg border-2 border-dashed px-5 py-8 text-center ${dragging ? "border-brand bg-blush-50" : "border-surface-border bg-surface-muted/40"}`}
          >
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white text-brand shadow-sm">
              <Upload size={21} aria-hidden="true" />
            </span>
            <p className="mt-3 font-medium text-ink">Seret file spreadsheet ke sini</p>
            <p className="mt-1 text-sm text-ink-soft">atau pilih file dari perangkat Anda (maksimal 10 MB)</p>
            <input ref={fileInputRef} className="sr-only" type="file" accept=".xlsx,.xls,.csv" onChange={handleFileChange} />
            <Button type="button" variant="secondary" size="sm" className="mt-4" disabled={loading} onClick={() => fileInputRef.current?.click()}>
              Browse File
            </Button>
          </div>
          {file ? (
            <div className="flex items-center gap-3 rounded-md border border-surface-border bg-white p-3">
              <FileSpreadsheet size={20} className="shrink-0 text-brand" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{file.name}</p>
                <p className="text-xs text-ink-soft">{(file.size / 1024).toFixed(1)} KB · {file.name.split(".").pop()?.toUpperCase()}</p>
              </div>
              {loading ? <span className="text-sm text-ink-soft">Membaca file…</span> : (
                <button type="button" className="rounded p-1 text-ink-soft hover:bg-surface-muted" onClick={clearWorkbook} aria-label="Hapus file">
                  <X size={17} />
                </button>
              )}
            </div>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-blush-50/70 p-3">
            <p className="text-sm text-ink-soft">Template hanya sebagai panduan. File dengan susunan kolom lain tetap bisa dipetakan.</p>
            <Button type="button" variant="ghost" size="sm" onClick={downloadTemplate}>
              <Download size={15} aria-hidden="true" /> Unduh template
            </Button>
          </div>
        </div>
      ) : null}

      {step === "mapping" && selectedSheet ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-surface-muted p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">{file?.name}</p>
              <p className="text-xs text-ink-soft">{selectedSheet.rows.length.toLocaleString("id")} baris terdeteksi</p>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="guest-sheet" className="text-sm text-ink-soft">Lembar</label>
              <select id="guest-sheet" className={INPUT} value={sheetIndex} onChange={(event) => configureSheet(sheets[Number(event.target.value)], Number(event.target.value))}>
                {sheets.map((sheet, index) => <option key={`${sheet.name}-${index}`} value={index}>{sheet.name || `Lembar ${index + 1}`}</option>)}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="guest-header-row" className="text-sm font-medium text-ink">Baris judul kolom</label>
            <select id="guest-header-row" className={INPUT} value={headerRow} onChange={(event) => changeHeaderRow(Number(event.target.value))}>
              {selectedSheet.rows.slice(0, MAX_HEADER_SCAN_ROWS).map((row, index) => (
                <option key={index} value={index}>Baris {index + 1}: {row.slice(0, 4).map((cell) => formatCell(cell)).filter(Boolean).join(" · ") || "(kosong)"}</option>
              ))}
            </select>
            <span className={`text-xs ${headerDetected ? "text-success" : "text-[#8A6428]"}`}>
              {headerDetected ? "Baris judul terdeteksi otomatis" : "Belum dikenali otomatis — pilih baris judul secara manual"}
            </span>
          </div>

          <div className="overflow-hidden rounded-lg border border-surface-border">
            <div className="hidden grid-cols-[minmax(120px,1fr)_minmax(160px,1.2fr)_minmax(180px,1.3fr)] gap-2 bg-surface-muted px-3 py-2 text-xs font-semibold text-ink-soft sm:grid">
              <span>Kolom spreadsheet</span><span>Contoh nilai</span><span>Petakan ke data Lanila</span>
            </div>
            <div className="max-h-[45vh] divide-y divide-surface-border overflow-y-auto">
              {columnCount === 0 ? <p className="p-4 text-sm text-ink-soft">Lembar ini kosong. Pilih lembar kerja lain atau unggah file yang berisi data.</p> : null}
              {Array.from({ length: columnCount }, (_, column) => {
                const header = formatCell(headers[column]);
                const samples = selectedSheet.rows.slice(headerRow + 1, headerRow + 4).map((row) => formatCell(row[column])).filter(Boolean);
                return (
                  <div key={column} className="grid grid-cols-1 items-center gap-1 px-3 py-2 sm:grid-cols-[minmax(120px,1fr)_minmax(160px,1.2fr)_minmax(180px,1.3fr)] sm:gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{columnLabel(column)} · {header || "Kolom tanpa judul"}</p>
                    </div>
                    <p className="truncate text-xs text-ink-soft" title={samples.join(", ")}>{samples.join(" · ") || "—"}</p>
                    <select
                      aria-label={`Pemetaan kolom ${header || columnLabel(column)}`}
                      className={`${INPUT} w-full sm:w-auto`}
                      value={Object.entries(mapping).find(([, mappedColumn]) => mappedColumn === column)?.[0] ?? ""}
                      onChange={(event) => updateMapping(column, event.target.value)}
                    >
                      <option value="">Abaikan kolom</option>
                      {GUEST_IMPORT_FIELDS.map((field) => {
                        return <option key={field.key} value={field.key}>{field.label}</option>;
                      })}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="text-xs text-ink-soft">Kolom yang tidak dipetakan akan diabaikan. Nama dan jumlah orang wajib valid sebelum data dapat diimpor.</p>
        </div>
      ) : null}

      {(step === "preview" || step === "confirm") ? (
        <div className="space-y-4">
          {step === "preview" ? (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {[
                  ["Total baris", summary.total],
                  ["Valid", summary.valid],
                  ["Tidak valid", summary.invalid],
                  ["Duplikat", summary.duplicates],
                  ["Perlu ditinjau", summary.review],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-md border border-surface-border bg-white p-2 text-center">
                    <p className="text-lg font-semibold text-ink">{value}</p><p className="text-xs text-ink-soft">{label}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <label htmlFor="duplicate-mode" className="block text-sm font-medium text-ink">Jika ditemukan tamu duplikat</label>
                  <select id="duplicate-mode" className={`${INPUT} mt-1`} value={duplicateMode} onChange={(event) => setDuplicateMode(event.target.value as DuplicateMode)}>
                    <option value="skip">Lewati duplikat</option>
                    <option value="update">Perbarui tamu yang cocok</option>
                    <option value="new">Impor sebagai tamu baru</option>
                  </select>
                </div>
                <p className="max-w-lg text-xs text-ink-soft">Pencocokan menggunakan nama persis dan nomor telepon bila tersedia; nama yang hanya mirip tidak digabung.</p>
              </div>

              <div className="overflow-x-auto rounded-lg border border-surface-border">
                <table className="min-w-[1150px] w-full text-xs">
                  <thead className="sticky top-0 bg-surface-muted text-left text-ink-soft">
                    <tr>
                      <th className="px-2 py-2">Impor</th><th className="px-2 py-2">Baris</th><th className="px-2 py-2">Nama</th><th className="px-2 py-2">Kelompok</th><th className="px-2 py-2">Kontak</th><th className="px-2 py-2">Jumlah</th><th className="px-2 py-2">Status</th><th className="px-2 py-2">Alamat</th><th className="px-2 py-2">Catatan</th><th className="px-2 py-2">Pemeriksaan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border">
                    {pageRows.map((row) => {
                      const rowChecked = !excluded.has(row.rowNumber);
                      return (
                        <tr key={row.rowNumber} className={row.issues.length || row.duplicate ? "bg-warning-bg/40" : ""}>
                          <td className="px-2 py-2"><input type="checkbox" aria-label={`Sertakan baris ${row.rowNumber}`} checked={rowChecked} onChange={(event) => excludeRow(row.rowNumber, !event.target.checked)} /></td>
                          <td className="px-2 py-2 text-ink-soft">{row.rowNumber}</td>
                          <td className="px-2 py-2"><input aria-label={`Nama baris ${row.rowNumber}`} className={`${INPUT} w-36`} value={row.values.name} onChange={(event) => editRow(row.rowNumber, "name", event.target.value)} /></td>
                          <td className="px-2 py-2"><input aria-label={`Kelompok baris ${row.rowNumber}`} className={`${INPUT} w-28`} value={row.values.category} onChange={(event) => editRow(row.rowNumber, "category", event.target.value)} /></td>
                          <td className="px-2 py-2"><input aria-label={`Kontak baris ${row.rowNumber}`} className={`${INPUT} w-32`} value={row.values.phone} onChange={(event) => editRow(row.rowNumber, "phone", event.target.value)} /></td>
                          <td className="px-2 py-2"><input aria-label={`Jumlah orang baris ${row.rowNumber}`} className={`${INPUT} w-20`} value={row.values.pax} onChange={(event) => editRow(row.rowNumber, "pax", event.target.value)} /></td>
                          <td className="px-2 py-2">
                            <select aria-label={`Status baris ${row.rowNumber}`} className={INPUT} value={row.values.rsvp} onChange={(event) => editRow(row.rowNumber, "rsvp", event.target.value)}>
                              {!RSVP_STATUSES.includes(row.values.rsvp as Guest["rsvp"]) ? <option value={row.values.rsvp}>Perlu diperbaiki: {row.values.rsvp || "(kosong)"}</option> : null}
                              {RSVP_STATUSES.map((status) => <option key={status} value={status}>{RSVP_LABEL[status]}</option>)}
                            </select>
                          </td>
                          <td className="px-2 py-2"><input aria-label={`Alamat baris ${row.rowNumber}`} className={`${INPUT} w-36`} value={row.values.address} onChange={(event) => editRow(row.rowNumber, "address", event.target.value)} /></td>
                          <td className="px-2 py-2"><input aria-label={`Catatan baris ${row.rowNumber}`} className={`${INPUT} w-36`} value={row.values.notes} onChange={(event) => editRow(row.rowNumber, "notes", event.target.value)} /></td>
                          <td className="max-w-64 px-2 py-2">
                            {row.empty ? <span className="text-ink-soft">Baris kosong</span> : null}
                            {row.issues.map((issue) => <p key={issue} className="text-danger">{issue}</p>)}
                            {row.duplicate ? <p className="text-[#8A6428]">{row.duplicate.kind === "existing" ? duplicateMode === "update" ? "Akan diperbarui" : duplicateMode === "new" ? "Akan dibuat sebagai tamu baru" : "Sudah ada di daftar" : row.duplicate.kind === "file" ? "Duplikat dalam file" : duplicateMode === "new" ? "Cocokan sama; akan dibuat sebagai tamu baru" : "Cocokan duplikat tidak tunggal"}</p> : null}
                            {!row.empty && !row.issues.length && !row.duplicate ? <span className="text-success">Siap diimpor</span> : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between text-xs text-ink-soft">
                <span>Pratinjau {page * rowsPerPage + 1}–{Math.min((page + 1) * rowsPerPage, assessed.length)} dari {assessed.length.toLocaleString("id")} baris (maks. 100 per halaman).</span>
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage((current) => current - 1)}>Sebelumnya</Button>
                  <Button type="button" variant="secondary" size="sm" disabled={page + 1 >= pageCount} onClick={() => setPage((current) => current + 1)}>Berikutnya</Button>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-ink-soft">Periksa ringkasan akhir. Baris bermasalah atau yang tidak dipilih tidak akan disimpan.</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[["Ditambahkan", summary.added], ["Diperbarui", summary.updated], ["Dilewati", summary.skipped], ["Perlu diperbaiki", summary.invalid]].map(([label, count]) => (
                  <div key={label} className="rounded-md border border-surface-border bg-surface-muted/50 p-3 text-center">
                    <p className="text-xl font-semibold text-ink">{count}</p><p className="text-xs text-ink-soft">{label}</p>
                  </div>
                ))}
              </div>
              <div className="rounded-md bg-blush-50/70 p-3 text-sm text-ink-soft">
                {duplicateMode === "skip" ? "Tamu yang cocok dengan data yang sudah ada akan dilewati." : duplicateMode === "update" ? "Tamu cocok yang tidak ambigu akan diperbarui setelah konfirmasi; duplikat di dalam file dilewati." : "Baris yang ditandai duplikat akan tetap ditambahkan sebagai catatan tamu baru."}
                {" "}Data hanya akan disimpan ke workspace akun yang sedang aktif.
              </div>
              <label className="flex items-start gap-2 text-sm text-ink">
                <input type="checkbox" className="mt-1" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
                Saya sudah meninjau data dan menyetujui perubahan di atas.
              </label>
            </div>
          )}
        </div>
      ) : null}

      {error ? <div role="alert" className="mt-4 flex items-start gap-2 rounded-md bg-danger-bg px-3 py-2.5 text-sm text-[#962F27]"><AlertCircle size={16} className="mt-0.5 shrink-0" />{error}</div> : null}

      <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-surface-border pt-4">
        <div>
          {step === "mapping" ? <Button type="button" variant="ghost" onClick={() => setStep("upload")}><ArrowLeft size={15} /> Ganti file</Button> : null}
          {step === "preview" ? <Button type="button" variant="ghost" onClick={() => setStep("mapping")}><ArrowLeft size={15} /> Ubah pemetaan</Button> : null}
          {step === "confirm" ? <Button type="button" variant="ghost" onClick={() => { setConfirmed(false); setStep("preview"); }}><ArrowLeft size={15} /> Kembali ke pratinjau</Button> : null}
        </div>
        <div className="flex gap-2">
          {step === "upload" ? <Button type="button" variant="secondary" onClick={onClose}>Batal</Button> : null}
          {step === "mapping" ? <Button type="button" onClick={showPreview} disabled={!selectedSheet || !selectedSheet.rows.length}>Lihat pratinjau <ArrowRight size={15} /></Button> : null}
          {step === "preview" ? <Button type="button" onClick={() => { setConfirmed(false); setStep("confirm"); }} disabled={importEntries.length === 0}>Lanjutkan <ArrowRight size={15} /></Button> : null}
          {step === "confirm" ? <Button type="button" loading={saving} disabled={!confirmed || importEntries.length === 0} onClick={commitImport}><Check size={15} /> Konfirmasi & impor {importEntries.length.toLocaleString("id")} baris</Button> : null}
        </div>
      </div>
    </Modal>
  );
}
