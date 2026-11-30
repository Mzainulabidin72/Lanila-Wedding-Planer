import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import clsx from "clsx";
import { LayoutDashboard, MapPinned, Wallet, Store, Menu } from "lucide-react";
import { sidebarGroups } from "./Sidebar";
import { LanilaAppIcon } from "@/components/brand/LanilaAppIcon";

export function MobileNav({ workspaceId }: { workspaceId: string }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const w = `/w/${workspaceId}`;
  const items = [
    { href: `${w}/dashboard`, label: "Home", icon: LayoutDashboard },
    { href: `${w}/peta-persiapan`, label: "Persiapan", icon: MapPinned },
    { href: `${w}/budget`, label: "Budget", icon: Wallet },
    { href: `${w}/vendor`, label: "Vendor", icon: Store },
    { href: `${w}/settings`, label: "Lainnya", icon: Menu },
  ];
  useEffect(() => setOpen(false), [pathname]);

  return (
    <>
    {open ? (
      <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Navigasi aplikasi">
        <button type="button" className="absolute inset-0 bg-ink/35" aria-label="Tutup menu" onClick={() => setOpen(false)} />
        <aside className="absolute bottom-0 left-0 top-0 flex w-[min(84vw,320px)] flex-col bg-surface-card px-4 py-5 shadow-soft">
          <div className="mb-5 flex items-center gap-2.5 border-b border-surface-border pb-4">
            <LanilaAppIcon size={36} />
            <div>
              <p className="font-extrabold tracking-tight text-lanila-navy">Lanila</p>
              <p className="text-xs text-ink-faint">Wedding Planner</p>
            </div>
          </div>
          <nav className="flex-1 space-y-4 overflow-y-auto">
            {sidebarGroups(workspaceId).map((group) => (
              <div key={group.label}>
                <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">{group.label}</p>
                {group.items.map((item) => {
                  const active = pathname === item.href;
                  const Icon = item.icon;
                  return (
                    <Link key={item.href} to={item.href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
                      className={clsx("mb-0.5 flex min-h-11 items-center gap-3 rounded-md px-3 text-sm", active ? "bg-blush-50 font-medium text-brand" : "text-ink-soft hover:bg-surface-muted")}>
                      <Icon size={18} className={active ? "text-brand" : "text-ink-faint"} />{item.label}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>
      </div>
    ) : null}
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-surface-border bg-surface-card md:hidden">
      {items.map((item) => {
        const active = pathname === item.href;
        const Icon = item.icon;
        if (item.label === "Lainnya") {
          return (
            <button key={item.href} type="button" onClick={() => setOpen(true)}
              className="flex min-h-[58px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] text-ink-faint">
              <Icon size={19} /><span>{item.label}</span>
            </button>
          );
        }
        return (
          <Link
            key={item.href}
            to={item.href}
            className={clsx(
              "flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px]",
              active ? "text-blush-600" : "text-ink-faint"
            )}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={19} />
            {item.label}
          </Link>
        );
      })}
    </nav>
    </>
  );
}
