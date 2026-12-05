import Link from "next/link";

export default function AdminNotFound() {
  return (
    <div className="a-card mx-auto mt-10 max-w-lg p-8 text-center">
      <h1 className="font-display text-[28px] text-fg">Not found</h1>
      <p className="mt-2 text-[13.5px] text-muted">That admin page or record does not exist.</p>
      <Link href="/admin/" className="a-btn a-btn-secondary mt-6">
        Back to dashboard
      </Link>
    </div>
  );
}
