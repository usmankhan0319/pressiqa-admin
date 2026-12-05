import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

/** Unmatched URLs on the admin origin (the public site lives on SITE_URL). */
export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-night px-6 text-center text-fg">
      <div>
        <p className="text-sm uppercase tracking-widest text-muted">404</p>
        <h1 className="mt-3 text-3xl font-semibold">Page not found</h1>
        <p className="mt-3 text-muted">This address is not part of the admin.</p>
        <Link href="/admin/" className="mt-6 inline-block text-accent hover:underline">
          Go to the admin dashboard
        </Link>
      </div>
    </main>
  );
}
