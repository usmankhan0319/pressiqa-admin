"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, ApiError, errorMessage } from "./api";
import { checkPassword, PASSWORD_HINT } from "./auth-forms";
import { useAdminUser } from "./context";
import { useToast } from "./overlay";
import { Badge, Button, Card, KeyValue, Notice, PageHeader, TextInput } from "./ui";

export function AccountPage({ permissionDescriptions }: { permissionDescriptions: Record<string, string> }) {
  const user = useAdminUser();
  const toast = useToast();
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!current) errs.currentPassword = "Enter your current password.";
    const policy = checkPassword(next);
    if (policy) errs.newPassword = policy;
    else if (next === current) errs.newPassword = "Choose a password different from the current one.";
    if (next !== confirmPw) errs.confirm = "The two passwords do not match.";
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await api.post("auth/password/change", { currentPassword: current, newPassword: next }, { redirectOn401: false });
      setCurrent("");
      setNext("");
      setConfirmPw("");
      toast.success("Password changed. Other devices were signed out.");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/admin/login/?changed=1");
        return;
      }
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader title="Account" description="Your profile and password." />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card title="Profile" description="Ask an Administrator to change your name, email or role.">
          <dl className="divide-y divide-line">
            <KeyValue label="Name">{user.name}</KeyValue>
            <KeyValue label="Email">{user.email}</KeyValue>
            <KeyValue label="Role">
              <Badge tone="gold">{user.role.name}</Badge>
            </KeyValue>
            <KeyValue label="Permissions">
              <ul className="space-y-1">
                {user.permissions.map((p) => (
                  <li key={p} className="text-[13px]">
                    <span className="font-mono text-[12px] text-fg-2">{p}</span>
                    {permissionDescriptions[p] && <span className="text-muted"> · {permissionDescriptions[p]}</span>}
                  </li>
                ))}
              </ul>
            </KeyValue>
          </dl>
        </Card>
        <Card title="Change password" description="You stay signed in here; other sessions are signed out.">
          <form onSubmit={submit} className="space-y-4" noValidate>
            {error && (
              <Notice tone="danger">
                <span role="alert">{error}</span>
              </Notice>
            )}
            <TextInput label="Current password" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} error={errors.currentPassword} required />
            <TextInput label="New password" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} hint={PASSWORD_HINT} error={errors.newPassword} required />
            <TextInput label="Confirm new password" type="password" autoComplete="new-password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} error={errors.confirm} required />
            <Button type="submit" variant="primary" loading={busy} disabled={!current || !next || !confirmPw}>
              Change password
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
