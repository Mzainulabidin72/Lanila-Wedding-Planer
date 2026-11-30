import { useEffect, useState } from "react";
import { getCountdown, formatDate } from "@/lib/derive";

export function CountdownWidget({ weddingDate }: { weddingDate?: string }) {
  const [now, setNow] = useState(() => getCountdown(weddingDate));

  useEffect(() => {
    const id = setInterval(() => setNow(getCountdown(weddingDate)), 1000);
    return () => clearInterval(id);
  }, [weddingDate]);

  if (!now.isSet) {
    return (
      <div className="rounded-lg border border-white/70 bg-white/55 px-4 py-3">
        <p className="text-xs font-medium uppercase tracking-[0.12em] text-brand">Tanggal pernikahan</p>
        <p className="mt-1 text-sm text-ink-soft">Belum diatur</p>
      </div>
    );
  }

  if (now.isPast) {
    return (
      <div className="rounded-lg border border-white/70 bg-white/55 px-4 py-3">
        <p className="text-xs font-medium uppercase tracking-[0.12em] text-brand">Hari istimewa</p>
        <p className="mt-1 text-sm font-semibold text-ink">Acara telah berlangsung</p>
        <p className="mt-0.5 text-xs text-ink-soft">{formatDate(weddingDate)}</p>
      </div>
    );
  }

  const units = [
    { value: now.days, label: "Hari" },
    { value: now.hours, label: "Jam" },
    { value: now.minutes, label: "Menit" },
    { value: now.seconds, label: "Detik" },
  ];

  return (
    <div className="flex items-center gap-4">
      {units.map((u, i) => (
        <div key={u.label} className="flex items-center gap-4">
          <div className="text-center">
            <p className="text-2xl font-semibold tabular-nums text-ink">{String(u.value).padStart(2, "0")}</p>
            <p className="text-[11px] text-ink-faint">{u.label}</p>
          </div>
          {i < units.length - 1 ? <span className="text-lg text-surface-border">:</span> : null}
        </div>
      ))}
      <p className="ml-2 hidden text-sm text-ink-soft sm:block">menuju {formatDate(weddingDate)}</p>
    </div>
  );
}
