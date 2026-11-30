import { useStore, useWorkspace } from "@/lib/store";
import { getDisplayName, useAuth } from "@/lib/auth-context";
import { Card, CardBody, Button } from "@/components/ui";
import { formatDate, formatRupiah } from "@/lib/derive";
import { useState } from "react";
import { Modal } from "@/components/ui";

export default function WeddingSettingsPage() {
  const workspace = useWorkspace();
  const { profile, user } = useAuth();
  const { updateWeddingInfo } = useStore();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: workspace.name,
    weddingDate: workspace.weddingDate?.slice(0, 10) ?? "",
    weddingType: workspace.weddingType,
    venue: workspace.venue ?? "",
  });
  const [error, setError] = useState("");

  function openEdit() {
    setForm({
      name: workspace.name,
      weddingDate: workspace.weddingDate?.slice(0, 10) ?? "",
      weddingType: workspace.weddingType,
      venue: workspace.venue ?? "",
    });
    setError("");
    setOpen(true);
  }

  function save() {
    if (!form.name.trim()) {
      setError("Nama proyek wajib diisi.");
      return;
    }
    const saved = updateWeddingInfo({
      name: form.name,
      weddingDate: form.weddingDate ? new Date(`${form.weddingDate}T00:00:00`).toISOString() : undefined,
      weddingType: form.weddingType,
      venue: form.venue,
    });
    if (!saved) {
      setError("Informasi pernikahan gagal disimpan.");
      return;
    }
    setOpen(false);
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardBody className="space-y-3">
          <h3 className="font-medium text-ink">Informasi Pernikahan</h3>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <Info label="Nama Proyek" value={workspace.name} />
            <Info label="Tanggal Pernikahan" value={workspace.weddingDate ? formatDate(workspace.weddingDate) : "Belum diatur"} />
            <Info label="Jenis Acara" value={workspace.weddingType} />
            <Info label="Venue" value={workspace.venue ?? "-"} />
            <Info label="Target Budget" value={formatRupiah(workspace.targetBudget)} />
          </div>
          <Button variant="secondary" size="sm" onClick={openEdit}>
            Edit Informasi
          </Button>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-3">
          <h3 className="font-medium text-ink">Akun Pemilik</h3>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <Info label="Nama" value={getDisplayName(profile, user)} />
            <Info label="Email" value={user?.email ?? "-"} />
          </div>
          <p className="text-xs text-ink-faint">Data pernikahan ini hanya dapat diakses oleh akun ini.</p>
        </CardBody>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Edit Informasi Pernikahan" size="lg">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="sm:col-span-2 text-sm">
            <span className="mb-1 block text-ink-soft">Nama proyek *</span>
            <input data-autofocus value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="w-full px-3 py-2" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-ink-soft">Tanggal pernikahan</span>
            <input type="date" value={form.weddingDate} onChange={(event) => setForm({ ...form, weddingDate: event.target.value })} className="w-full px-3 py-2" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-ink-soft">Jenis acara</span>
            <input value={form.weddingType} onChange={(event) => setForm({ ...form, weddingType: event.target.value })} className="w-full px-3 py-2" />
          </label>
          <label className="sm:col-span-2 text-sm">
            <span className="mb-1 block text-ink-soft">Venue utama</span>
            <input value={form.venue} onChange={(event) => setForm({ ...form, venue: event.target.value })} className="w-full px-3 py-2" />
          </label>
          {error ? <p className="sm:col-span-2 text-xs text-danger">{error}</p> : null}
          <div className="sm:col-span-2 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
            <Button onClick={save}>Simpan Informasi</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-ink-faint">{label}</p>
      <p className="text-ink">{value}</p>
    </div>
  );
}
