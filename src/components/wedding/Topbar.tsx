import { Link, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { getDisplayName, useAuth } from "@/lib/auth-context";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function Topbar({ title }: { title: string }) {
  const { profile, user, signOut } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await signOut();
    navigate("/login", { replace: true });
  }

  const displayName = getDisplayName(profile, user);

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-surface-border bg-surface/95 px-5 py-4 backdrop-blur">
      <h1 className="truncate pr-3 text-base font-semibold text-ink sm:text-lg">{title}</h1>
      <div className="flex items-center gap-3">
        <Link
          to="settings/account"
          title={displayName}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-blush-200 bg-blush-50 text-xs font-semibold text-brand"
        >
          {initials(displayName)}
        </Link>
        <span className="hidden text-sm text-ink-muted sm:inline">{displayName}</span>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 rounded-md border border-surface-border px-2.5 py-1.5 text-xs text-ink-muted hover:bg-surface hover:text-ink"
          title="Keluar"
        >
          <LogOut size={14} />
          <span className="hidden sm:inline">Keluar</span>
        </button>
      </div>
    </header>
  );
}
