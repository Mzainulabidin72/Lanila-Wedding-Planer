import { Card, CardBody, Badge } from "@/components/ui";
import { useAuth, getDisplayName } from "@/lib/auth-context";
import { UserCircle } from "lucide-react";
import { Link } from "react-router-dom";

export default function AccountSettingsPage() {
  const { profile, user } = useAuth();
  const displayName = getDisplayName(profile, user);
  const email = user?.email ?? "-";

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card>
        <CardBody className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blush-50 text-brand">
              <UserCircle size={24} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-ink">{displayName}</h3>
                <Badge tone="brand">Akun Terverifikasi</Badge>
              </div>
              <p className="mt-0.5 text-sm text-ink-soft">{email}</p>
            </div>
          </div>
          <div className="grid gap-3 border-t border-surface-border pt-4 text-sm sm:grid-cols-2">
            <div><p className="text-xs text-ink-faint">Nama tampilan</p><p className="mt-1 text-ink">{displayName}</p></div>
            <div><p className="text-xs text-ink-faint">Email akun</p><p className="mt-1 text-ink">{email}</p></div>
          </div>
          <p className="text-xs text-ink-faint">Pengaturan kata sandi dan keamanan hanya dapat dilakukan melalui layanan autentikasi Lanila yang telah dikonfigurasi.</p>
          <Link to="../settings" relative="path" className="inline-flex text-sm font-medium text-brand hover:underline">Kelola Informasi Pernikahan →</Link>
        </CardBody>
      </Card>
    </div>
  );
}
