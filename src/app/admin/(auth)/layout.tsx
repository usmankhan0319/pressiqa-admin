import { AdminProviders } from "@/components/admin/context";

/** Sign-in, forgot and reset password: no session required. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminProviders user={null}>
      <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,rgb(212_188_138/0.07),transparent_70%)]"
        />
        <div className="relative w-full max-w-[400px]">
          <div className="mb-8 flex flex-col items-center text-center">
            <span className="mb-4 grid size-10 place-items-center rounded-md border border-[color-mix(in_srgb,var(--a-gold)_45%,transparent)] font-display text-[24px] leading-none text-gold">
              P
            </span>
            <p className="font-display text-[28px] leading-none text-fg">Pressiqa</p>
            <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">Content &amp; Leads Admin</p>
          </div>
          {children}
        </div>
      </div>
    </AdminProviders>
  );
}
