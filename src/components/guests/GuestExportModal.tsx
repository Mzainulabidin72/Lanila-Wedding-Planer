import { useMemo, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { RSVP_LABEL } from "@/lib/guests";
import { createGuestCsv, createGuestXlsx, type GuestExportRow } from "@/lib/guest-spreadsheet";
import type { Guest } from "@/lib/types";

type ExportScope = "all" | "filtered" | "hadir" | "belum" | "tidak_hadir";
type ExportFormat = "xlsx" | "csv";

interface Props {
  guests: Guest[];
  filteredGuests: Guest[];
  filtered: boolean;
  onClose: () => void;
}

const SCOPES: { value: ExportScope; label: string; status?: Guest["rsvp"] }[] = [
  { value: "all", label: "Semua tamu" },
  { value: "filtered", label: "Tamu yang sedang difilter" },
  { value: "hadir", label: "Hadir", status: "hadir" },
  { value: "belum", label: "Menunggu konfirmasi", status: "belum" },
  { value: "tidak_hadir", label: "Tidak hadir", status: "tidak_hadir" },
];

export function GuestExportModal({ guests, filteredGuests, filtered, onClose }: Props) {
  const [scope, setScope] = useState<ExportScope>("all");
  const [format, setFormat] = useState<ExportFormat>("xlsx");
  const [error, setError] = useState("");
  const scopedGuests = useMemo(() => {
    if (scope === "filtered") return filteredGuests;
    const status = SCOPES.find((item) => item.value === scope)?.status;
    return status ? guests.filter((guest) => guest.rsvp === status) : guests;
  }, [scope, guests, filteredGuests]);

  function download() {
    setError("");
    try {
      const rows: GuestExportRow[] = scopedGuests.map((guest) => ({
        name: guest.name,
        category: guest.category,
        phone: guest.phone ?? "",
        pax: guest.pax,
        rsvp: RSVP_LABEL[guest.rsvp],
        address: guest.address ?? "",
        notes: guest.notes ?? "",
      }));
      const today = new Date().toISOString().slice(0, 10);
      let blob: Blob;
      if (format === "csv") {
        blob = new Blob([createGuestCsv(rows)], { type: "text/csv;charset=utf-8" });
      } else {
        const bytes = createGuestXlsx(rows);
        const buffer = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(buffer).set(bytes);
        blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Daftar-Tamu-${today}.${format}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onClose();
    } catch {
      setError("File ekspor gagal dibuat. Silakan coba lagi.");
    }
  }

  return (
    <Modal open onClose={onClose} title="Ekspor Tamu" size="lg">
      <div className="space-y-5">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Data yang akan diekspor</legend>
          <div className="space-y-2">
            {SCOPES.map((option) => (
              <label key={option.value} className="flex items-center gap-2 text-sm text-ink">
                <input type="radio" name="guest-export-scope" value={option.value} checked={scope === option.value} onChange={() => setScope(option.value)} />
                {option.label}
                {option.value === "filtered" && filtered ? <span className="text-xs text-ink-soft">(filter pencarian aktif)</span> : null}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Format file</legend>
          <div className="grid grid-cols-2 gap-2">
            {([
              ["xlsx", "Excel (.xlsx)"],
              ["csv", "CSV (.csv)"],
            ] as const).map(([value, label]) => (
              <label key={value} className={`flex cursor-pointer items-center gap-2 rounded-md border p-3 text-sm ${format === value ? "border-brand bg-blush-50" : "border-surface-border"}`}>
                <input type="radio" name="guest-export-format" value={value} checked={format === value} onChange={() => setFormat(value)} />
                <FileSpreadsheet size={17} className="text-brand" aria-hidden="true" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="rounded-md bg-surface-muted p-3 text-sm text-ink-soft">
          <strong className="text-ink">{scopedGuests.length.toLocaleString("id")} tamu</strong> akan diekspor dengan nama, kelompok, nomor telepon, jumlah orang, status, alamat, dan catatan. ID internal dan metadata akun tidak disertakan.
          {format === "xlsx" ? <p className="mt-1 text-xs">File Excel berisi filter kolom, header tebal, lebar kolom yang disesuaikan, dan baris judul yang dibekukan.</p> : null}
        </div>

        {error ? <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-sm text-[#962F27]">{error}</p> : null}

        <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Batal</Button>
          <Button type="button" onClick={download} disabled={scopedGuests.length === 0}>
            <Download size={16} aria-hidden="true" /> Unduh {format.toUpperCase()}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
