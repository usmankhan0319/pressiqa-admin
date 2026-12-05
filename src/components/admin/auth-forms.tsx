"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, ApiError, errorMessage } from "./api";
import { Button, Notice, TextInput } from "./ui";

export const PASSWORD_HINT = "At least 12 characters, mixing letters with numbers or symbols.";

export function checkPassword(v: string): string | null {
  if (v.length < 12) return "Use at least 12 characters.";
  if (v.length > 128) return "Use at most 128 characters.";
  if (!/[a-zA-Z]/.test(v) || !/[0-9\W_]/.test(v)) return "Mix letters with numbers or symbols.";
  return null;
}

/** Only allow redirects back into the admin on this origin. */
function safeNext(next: string | undefined) {
  if (!next || !next.startsWith("/admin") || next.startsWith("//") || next.startsWith("/admin/login")) return "/admin/";
  return next;
}

function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="a-card p-6 sm:p-7">
      <h1 className="font-display text-[26px] leading-tight text-fg">{title}</h1>
      {subtitle && <p className="mt-1 text-[13px] text-muted">{subtitle}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api.post("auth/login", { email: email.trim(), password }, { redirectOn401: false });
      router.replace(safeNext(next));
      router.refresh();
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError) {
        setFields(err.fieldErrors);
        if (err.status === 422 && Object.keys(err.fieldErrors).length) return;
      }
      setError(errorMessage(err));
    }
  }

  return (
    <AuthCard title="Sign in" subtitle="Use your Pressiqa admin account.">
      {notice && (
        <Notice tone="info" className="mb-4">
          {notice}
        </Notice>
      )}
      {error && (
        <Notice tone="danger" className="mb-4">
          <span role="alert">{error}</span>
        </Notice>
      )}
      <form onSubmit={submit} className="space-y-4" noValidate>
        <TextInput label="Email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required error={fields.email} autoFocus />
        <TextInput
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          error={fields.password}
          aside={
            <Link href="/admin/forgot-password/" className="text-accent-2 hover:underline">
              Forgot password?
            </Link>
          }
        />
        <Button type="submit" variant="primary" className="w-full" loading={busy} disabled={!email || !password}>
          Sign in
        </Button>
      </form>
    </AuthCard>
  );
}

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post("auth/password/forgot", { email: email.trim() }, { redirectOn401: false });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard title="Reset your password" subtitle="We'll email a reset link if the address belongs to an admin account.">
      {sent ? (
        <div className="space-y-5">
          <Notice tone="info">If an account exists for {email}, a reset link is on its way. The link expires soon, so use it promptly.</Notice>
          <Link href="/admin/login/" className="a-btn a-btn-secondary w-full">
            Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && (
            <Notice tone="danger">
              <span role="alert">{error}</span>
            </Notice>
          )}
          <TextInput label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          <Button type="submit" variant="primary" className="w-full" loading={busy} disabled={!email}>
            Send reset link
          </Button>
          <p className="text-center text-[13px]">
            <Link href="/admin/login/" className="text-muted hover:text-fg">
              Back to sign in
            </Link>
          </p>
        </form>
      )}
    </AuthCard>
  );
}

export function ResetForm({ token }: { token?: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<string | undefined>();

  if (!token) {
    return (
      <AuthCard title="Reset link missing">
        <Notice tone="warn">This page needs the link from your reset email. Request a new one if it has expired.</Notice>
        <Link href="/admin/forgot-password/" className="a-btn a-btn-secondary mt-5 w-full">
          Request a new link
        </Link>
      </AuthCard>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const policy = checkPassword(password);
    if (policy) return setFieldErr(policy);
    if (password !== confirm) return setFieldErr("The two passwords do not match.");
    setFieldErr(undefined);
    setBusy(true);
    setError(null);
    try {
      await api.post("auth/password/reset", { token, password }, { redirectOn401: false });
      router.replace("/admin/login/?reset=1");
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.fieldErrors.password) setFieldErr(err.fieldErrors.password);
      else setError(errorMessage(err));
    }
  }

  return (
    <AuthCard title="Choose a new password" subtitle="Signing in again will be required on all devices.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && (
          <Notice tone="danger">
            <span role="alert">{error}</span>
          </Notice>
        )}
        <TextInput label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} hint={PASSWORD_HINT} error={fieldErr} required autoFocus />
        <TextInput label="Confirm new password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        <Button type="submit" variant="primary" className="w-full" loading={busy} disabled={!password || !confirm}>
          Set password
        </Button>
      </form>
    </AuthCard>
  );
}
