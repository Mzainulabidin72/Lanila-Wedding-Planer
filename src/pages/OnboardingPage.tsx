import { FormEvent, useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Heart,
  IndianRupee,
  Sparkles,
  Users,
} from "lucide-react";
import { LanilaLogo } from "@/components/brand/LanilaLogo";
import { Button, ProgressBar } from "@/components/ui";
import { useStore } from "@/lib/store";

const STEPS = ["Nama pasangan", "Tanggal pernikahan", "Target budget", "Ringkasan"];
const WEDDING_TYPES = ["Akad & Resepsi", "Akad saja", "Resepsi saja", "Pernikahan adat"];

/** Unduh teks sebagai file (cadangan data lama). */
function downloadTextFile(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const IMPORT_ERRORS: Record<string, string> = {
  "already-has-data": "Akun ini sudah punya proyek, jadi data lama tidak diimpor agar tidak menimpa.",
  "verification-failed": "Impor dibatalkan karena hasilnya gagal diverifikasi. Data kamu tidak diubah.",
  "source-invalid": "Data lama tidak dapat dibaca, jadi tidak diimpor.",
  "source-missing": "Data lama sudah tidak ada di browser ini.",
};

export default function OnboardingPage() {
  const navigate = useNavigate();
  const { workspace, createWorkspace, legacyEntries, importLegacyData, dismissLegacyData, getLegacyBackup } = useStore();
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [legacyMessage, setLegacyMessage] = useState("");
  const [form, setForm] = useState({ names: "", date: "", budget: "", type: "Akad & Resepsi" });
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Satu akun hanya punya satu proyek: jika sudah ada, jangan buat lagi (dan jangan menimpanya).
  if (workspace) return <Navigate to={`/w/${workspace.id}/dashboard`} replace />;

  useEffect(() => {
    if (step === 0) nameInputRef.current?.focus();
  }, [step]);

  const percent = Math.round(((step + 1) / STEPS.length) * 100);
  const legacyEntry = legacyEntries[0];

  function backupLegacy() {
    const file = getLegacyBackup();
    if (file) downloadTextFile(file.filename, file.content);
  }

  function importLegacy() {
    if (!legacyEntry) return;
    const ok = window.confirm(
      `Impor data lama "${legacyEntry.workspaceName}" ke akun kamu?\n\nData lama tetap disimpan sebagai cadangan dan tidak dihapus.`
    );
    if (!ok) return;
    const result = importLegacyData(legacyEntry.sourceKey);
    if (!result.ok) setLegacyMessage(IMPORT_ERRORS[result.reason] ?? "Data lama tidak dapat diimpor.");
    // jika berhasil, akun ini sudah punya proyek dan halaman otomatis dialihkan ke dashboard
  }

  function normalizeCoupleName(value: string) {
    const trimmed = value.trim().replace(/\s+/g, " ");
    return trimmed
      .split(" ")
      .map((word) => {
        if (!word) return word;
        if (/^(&|[&/,+])/.test(word)) return word;
        const match = word.match(/^([^A-Za-z\u00C0-\u024F]*)(.*)$/);
        if (!match) return word;
        const [, prefix, rest] = match;
        if (!rest) return word;
        return `${prefix}${rest.charAt(0).toLocaleUpperCase("id-ID")}${rest.slice(1)}`;
      })
      .join(" ");
  }

  function formatBudget(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 15);
    if (!digits) return "";
    return Number(digits).toLocaleString("id-ID");
  }

  function formatIndonesianDate(value: string) {
    if (!value) return "Belum ditentukan";
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return "Belum ditentukan";
    return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(date);
  }

  function next(event?: FormEvent) {
    event?.preventDefault();
    if (submittingRef.current) return;
    setError("");

    if (step === 0) {
      const normalized = normalizeCoupleName(form.names);
      if (!normalized) {
        setError("Masukkan nama pasangan, misalnya Abidin & Nila.");
        return;
      }
      setForm((current) => ({ ...current, names: normalized }));
    }

    if (step < STEPS.length - 1) {
      setStep((s) => s + 1);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    window.requestAnimationFrame(() => {
      const created = createWorkspace({
        name: normalizeCoupleName(form.names),
        weddingDate: form.date ? new Date(`${form.date}T00:00:00`).toISOString() : undefined,
        targetBudget: Number(form.budget.replace(/\D/g, "")) || 0,
        weddingType: form.type,
      });
      if (created) {
        navigate(`/w/${created.id}/dashboard`, { replace: true });
        return;
      }
      submittingRef.current = false;
      setSubmitting(false);
      setError("Proyek belum dapat disimpan. Periksa penyimpanan browser lalu coba lagi.");
    });
  }

  return (
    <main className="min-h-screen bg-[#FAF8F5] text-[#292421]">
      <div className="min-h-screen lg:grid lg:grid-cols-[44%_56%]">
        <aside className="relative hidden min-h-screen overflow-hidden bg-[#EDE5DD] lg:flex lg:flex-col lg:justify-between">
          <div className="relative z-10 px-10 pb-8 pt-9 xl:px-14 xl:pt-12">
            <LanilaLogo product="WEDDING PLANNER" tone="light" size={38} />
          </div>
          <div className="relative z-10 max-w-[620px] px-10 pb-2 xl:px-14">
            <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.28em] text-[#A36A5D]">Perjalanan baru</p>
            <h1 className="max-w-[520px] font-serif text-[clamp(2.8rem,4vw,4.7rem)] leading-[0.98] tracking-[-0.04em] text-[#292421]">
              Your Beautiful Journey Starts Here.
            </h1>
            <p className="mt-5 max-w-[480px] text-[15px] leading-7 text-[#68605B] xl:text-base">
              Rencanakan hari istimewamu dengan lebih mudah. Mulai dari hal kecil hingga setiap detail menuju hari pernikahan.
            </p>
          </div>
          <WeddingIllustration />
          <div className="pointer-events-none absolute bottom-0 left-0 h-24 w-24 rounded-tr-[100%] border-r border-t border-[#AD6652]/20" />
        </aside>

        <section className="flex min-h-screen flex-col bg-white lg:bg-[#FAF8F5]">
          <header className="flex items-center justify-between px-5 py-5 lg:hidden">
            <LanilaLogo product="WEDDING PLANNER" size={30} />
          </header>

          <div className="mx-auto flex w-full max-w-[620px] flex-1 flex-col px-5 pb-6 pt-2 sm:px-8 lg:justify-center lg:px-10 lg:py-10 xl:px-12">
            <div className="mb-8 lg:mb-10">
              <div className="mb-3 flex items-end justify-between">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#A36A5D]">Mulai bersama Lanila</p>
                  <p className="mt-1 text-sm font-semibold text-[#292421]">Langkah {step + 1} dari 4</p>
                </div>
                <span className="text-xs font-semibold tabular-nums text-[#A89B91]">{percent}%</span>
              </div>
              <ProgressBar percent={percent} tone="blush" size="sm" className="h-1.5 bg-[#EDE5DD]" label={`Langkah ${step + 1} dari 4`} />
              <div className="mt-3 hidden grid-cols-4 gap-2 text-[11px] text-[#A89B91] sm:grid">
                {STEPS.map((label, index) => (
                  <span key={label} className={index === step ? "font-semibold text-[#AD6652]" : index < step ? "text-[#7D716A]" : ""}>
                    {index + 1}. {label}
                  </span>
                ))}
              </div>
            </div>

            <form onSubmit={next} className="w-full max-w-[520px] animate-[onboardingEnter_420ms_ease-out]">
              {step === 0 && legacyEntry ? (
                <div role="region" aria-label="Data lama terdeteksi" className="mb-5 rounded-xl border border-[#E7E1DA] bg-[#F9F5F1] p-4 text-sm">
                  <p className="font-semibold text-[#292421]">Ada data dari versi lama aplikasi</p>
                  <p className="mt-1.5 leading-6 text-[#68605B]">
                    “{legacyEntry.workspaceName}” ditemukan. Data lama tidak otomatis menjadi milik akunmu.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button type="button" variant="secondary" size="sm" onClick={backupLegacy}>Unduh cadangan</Button>
                    <Button type="button" variant="secondary" size="sm" onClick={importLegacy}>Impor ke akun ini</Button>
                    <Button type="button" variant="ghost" size="sm" onClick={dismissLegacyData}>Tidak sekarang</Button>
                  </div>
                  {legacyMessage ? <p role="alert" className="mt-2 text-[#B8493F]">{legacyMessage}</p> : null}
                </div>
              ) : null}

              <div key={step} className="step-enter">
                {step === 0 && (
                  <>
                    <StepHeading
                      icon={<Users size={22} />}
                      title="Siapa pasangan yang akan merayakan hari istimewa ini?"
                      description="Awali perjalanan perencanaan pernikahanmu dengan nama kalian berdua."
                    />
                    <label className="mt-8 block">
                      <span className="mb-2 block text-sm font-semibold text-[#292421]">Nama Pasangan</span>
                      <div className="group relative">
                        <Heart className="absolute left-4 top-1/2 -translate-y-1/2 text-[#AD6652] transition-transform group-focus-within:scale-110" size={20} />
                        <input
                          ref={nameInputRef}
                          aria-label="Nama pasangan"
                          placeholder="Contoh: Abidin & Nila"
                          value={form.names}
                          onChange={(e) => setForm({ ...form, names: e.target.value })}
                          onBlur={(e) => setForm({ ...form, names: normalizeCoupleName(e.target.value) })}
                          className="h-16 w-full rounded-xl border border-[#DDD4CC] bg-white pl-12 pr-4 text-lg font-semibold shadow-[0_8px_24px_-18px_rgba(41,36,33,0.35)] outline-none transition focus:border-[#AD6652] focus:ring-4 focus:ring-[#AD6652]/10"
                        />
                      </div>
                    </label>
                  </>
                )}

                {step === 1 && (
                  <>
                    <StepHeading
                      icon={<CalendarDays size={22} />}
                      title="Kapan hari istimewa kalian?"
                      description="Tentukan tanggal pernikahan agar kami bisa membantu mengatur persiapan dengan lebih terarah."
                    />
                    <label className="mt-8 block">
                      <span className="mb-2 block text-sm font-semibold text-[#292421]">Tanggal Pernikahan</span>
                      <div className="group relative">
                        <CalendarDays className="absolute left-4 top-1/2 -translate-y-1/2 text-[#AD6652]" size={20} />
                        <input
                          type="date"
                          aria-label="Tanggal pernikahan"
                          value={form.date}
                          onChange={(e) => setForm({ ...form, date: e.target.value })}
                          className="h-16 w-full rounded-xl border border-[#DDD4CC] bg-white pl-12 pr-4 text-base font-semibold outline-none transition focus:border-[#AD6652] focus:ring-4 focus:ring-[#AD6652]/10"
                        />
                      </div>
                      <p className="mt-3 text-sm leading-6 text-[#7D716A]">
                        {form.date ? formatIndonesianDate(form.date) : "Tanggal masih bisa ditentukan nanti."}
                      </p>
                      {!form.date ? (
                        <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#F1E8E3] px-3 py-1.5 text-xs font-semibold text-[#9A5A4C]">
                          Belum Menentukan Tanggal
                        </span>
                      ) : (
                        <button type="button" onClick={() => setForm({ ...form, date: "" })} className="mt-2 text-sm font-semibold text-[#AD6652] underline-offset-4 hover:underline">
                          Belum menentukan tanggal
                        </button>
                      )}
                    </label>
                  </>
                )}

                {step === 2 && (
                  <>
                    <StepHeading
                      icon={<IndianRupee size={22} />}
                      title="Berapa target anggaran pernikahan kalian?"
                      description="Tentukan perkiraan anggaran untuk membantu mengelola pengeluaran pernikahan."
                    />
                    <label className="mt-8 block">
                      <span className="mb-2 block text-sm font-semibold text-[#292421]">Target Budget</span>
                      <div className="group relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-[#AD6652]">Rp</span>
                        <input
                          inputMode="numeric"
                          aria-label="Target budget"
                          placeholder="85.000.000"
                          value={form.budget}
                          onChange={(e) => setForm({ ...form, budget: formatBudget(e.target.value) })}
                          className="h-16 w-full rounded-xl border border-[#DDD4CC] bg-white pl-14 pr-4 text-lg font-semibold tabular-nums outline-none transition focus:border-[#AD6652] focus:ring-4 focus:ring-[#AD6652]/10"
                        />
                      </div>
                      <p className="mt-3 text-sm leading-6 text-[#7D716A]">
                        Anggaran ini hanya perkiraan dan tetap bisa disesuaikan kapan saja.
                      </p>
                      {!form.budget ? (
                        <span className="mt-2 inline-flex rounded-full bg-[#F1E8E3] px-3 py-1.5 text-xs font-semibold text-[#9A5A4C]">
                          Belum Menentukan Budget
                        </span>
                      ) : (
                        <button type="button" onClick={() => setForm({ ...form, budget: "" })} className="mt-2 text-sm font-semibold text-[#AD6652] underline-offset-4 hover:underline">
                          Belum menentukan budget
                        </button>
                      )}
                    </label>
                  </>
                )}

                {step === 3 && (
                  <>
                    <StepHeading
                      icon={<Sparkles size={22} />}
                      title="Satu langkah lagi menuju hari istimewa"
                      description="Periksa ringkasan singkat ini. Kamu masih bisa kembali untuk mengubah data."
                    />
                    <div className="mt-7 overflow-hidden rounded-2xl border border-[#E4DDD5] bg-white shadow-[0_16px_40px_-28px_rgba(41,36,33,0.32)]">
                      <ReviewRow label="Nama pasangan" value={normalizeCoupleName(form.names)} onEdit={() => setStep(0)} />
                      <ReviewRow label="Tanggal pernikahan" value={formatIndonesianDate(form.date)} onEdit={() => setStep(1)} />
                      <ReviewRow label="Target budget" value={form.budget ? `Rp ${form.budget}` : "Belum ditentukan"} onEdit={() => setStep(2)} />
                      <div className="px-5 py-4">
                        <label className="text-xs font-bold uppercase tracking-[0.12em] text-[#A89B91]" htmlFor="wedding-type">Jenis acara</label>
                        <select
                          id="wedding-type"
                          aria-label="Jenis acara"
                          value={form.type}
                          onChange={(e) => setForm({ ...form, type: e.target.value })}
                          className="mt-2 h-12 w-full rounded-lg border border-[#DDD4CC] bg-[#FAF8F5] px-3 text-sm font-semibold text-[#292421] outline-none focus:border-[#AD6652] focus:ring-4 focus:ring-[#AD6652]/10"
                        >
                          {WEDDING_TYPES.map((type) => <option key={type}>{type}</option>)}
                        </select>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {error ? (
                <div role="alert" className="mt-5 flex items-start gap-2.5 rounded-xl bg-[#FBEAE8] px-4 py-3 text-sm text-[#962F27]">
                  <AlertCircle size={18} className="mt-px shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}

              <div className="mt-8 flex items-center gap-3 border-t border-[#EEE8E2] pt-5">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setStep((current) => Math.max(0, current - 1))}
                  disabled={step === 0 || submitting}
                  className="h-12 px-3 text-[#68605B] sm:px-4"
                >
                  <ArrowLeft size={17} />
                  Kembali
                </Button>
                <Button
                  type="submit"
                  loading={submitting}
                  disabled={submitting}
                  className="ml-auto h-12 min-w-[140px] rounded-xl bg-[#AD6652] px-5 text-white shadow-[0_10px_24px_-12px_rgba(173,102,82,0.7)] hover:bg-[#965744] active:translate-y-px"
                >
                  {submitting ? "Menyimpan…" : step === STEPS.length - 1 ? "Mulai Perencanaan" : "Lanjut"}
                  {!submitting ? step === STEPS.length - 1 ? <Check size={17} /> : <ArrowRight size={17} /> : null}
                </Button>
              </div>
            </form>
          </div>
        </section>
      </div>
    </main>
  );
}

function StepHeading({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div>
      <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-full border border-[#E4D4CC] bg-[#FBF4F1] text-[#AD6652]">
        {icon}
      </div>
      <h2 className="max-w-[520px] text-[clamp(1.75rem,3vw,2.35rem)] font-semibold leading-[1.16] tracking-[-0.035em] text-[#292421]">
        {title}
      </h2>
      <p className="mt-3 max-w-[500px] text-[15px] leading-7 text-[#7D716A]">{description}</p>
    </div>
  );
}

function ReviewRow({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[#EEE8E2] px-5 py-4">
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#A89B91]">{label}</p>
        <p className="mt-1 truncate text-sm font-semibold text-[#292421]">{value}</p>
      </div>
      <button type="button" onClick={onEdit} className="shrink-0 rounded-lg px-2 py-2 text-xs font-bold text-[#AD6652] hover:bg-[#FBF4F1]" aria-label={`Edit ${label}`}>
        Ubah
      </button>
    </div>
  );
}

function WeddingIllustration() {
  return (
    <div className="pointer-events-none absolute bottom-0 right-0 h-[58%] w-[92%]" aria-hidden="true">
      <svg viewBox="0 0 680 520" className="absolute bottom-0 right-0 h-full w-full" fill="none">
        <path d="M266 520V238C266 110 364 40 475 40C586 40 650 111 650 238V520" fill="#F7F1EB" />
        <path d="M292 520V248C292 139 373 78 469 78C548 78 614 135 614 238V520" stroke="#D7C8BC" strokeWidth="2" />
        <circle cx="468" cy="230" r="102" fill="#E8D9CD" opacity=".72" />
        <path d="M387 520C393 415 414 339 468 339C522 339 547 415 553 520H387Z" fill="#9F9A91" opacity=".55" />
        <circle cx="434" cy="317" r="23" fill="#B59A86" />
        <circle cx="502" cy="317" r="23" fill="#B59A86" />
        <path d="M418 342C422 380 430 419 441 520H358C366 431 379 372 418 342Z" fill="#FAF8F5" />
        <path d="M518 342C514 380 506 419 495 520H578C570 431 557 372 518 342Z" fill="#FAF8F5" />
        <path d="M434 339C434 339 455 365 468 388C481 365 502 339 502 339" stroke="#AD6652" strokeWidth="8" strokeLinecap="round" />
        <path d="M266 520H650" stroke="#CFC1B4" strokeWidth="2" />
        <g opacity=".88" stroke="#AD6652" strokeWidth="3" strokeLinecap="round">
          <path d="M257 520C245 432 260 350 304 290" />
          <path d="M276 392C250 369 236 347 229 320" />
          <path d="M288 354C315 338 332 316 344 289" />
          <path d="M604 520C616 432 601 350 557 290" />
          <path d="M585 392C611 369 625 347 632 320" />
          <path d="M573 354C546 338 529 316 517 289" />
        </g>
        <g fill="#D98778">
          <circle cx="229" cy="320" r="10" /><circle cx="344" cy="289" r="9" />
          <circle cx="632" cy="320" r="10" /><circle cx="517" cy="289" r="9" />
          <circle cx="304" cy="290" r="8" /><circle cx="557" cy="290" r="8" />
        </g>
      </svg>
      <div className="absolute bottom-7 right-10 rounded-full border border-white/60 bg-white/75 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#8F6257] shadow-soft backdrop-blur-sm">
        Disusun dengan cinta
      </div>
    </div>
  );
}
