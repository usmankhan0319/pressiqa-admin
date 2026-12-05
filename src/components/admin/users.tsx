"use client";

import { useState } from "react";
import { api, ApiError, errorMessage } from "./api";
import { checkPassword, PASSWORD_HINT } from "./auth-forms";
import { useAdminUser } from "./context";
import { formatDate, timeAgo, useApi, useApiList, useDebounced } from "./hooks";
import { Modal, useConfirm, useToast } from "./overlay";
import type { Role, UserRow } from "./types";
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, SelectInput, TableSkeleton, TextInput, cx } from "./ui";

export type RoleInfo = { key: string; name: string; description: string; permissions: { key: string; description: string }[] };

function roleKeyOf(u: UserRow, roles: Role[]) {
  return u.role?.key ?? roles.find((r) => r.id === u.roleId)?.key ?? "";
}

export function UsersManager({ roleInfo }: { roleInfo: RoleInfo[] }) {
  const me = useAdminUser();
  const toast = useToast();
  const confirm = useConfirm();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const dq = useDebounced(q.trim());
  const list = useApiList<UserRow>("admin/users", { q: dq, page, pageSize: 50 });
  const rolesQ = useApi<Role[]>("admin/roles");
  const roles = Array.isArray(rolesQ.data) ? rolesQ.data : [];
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "", roleKey: "editor" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const roleName = (key: string) => roleInfo.find((r) => r.key === key)?.name ?? roles.find((r) => r.key === key)?.name ?? key;
  const roleOptions = (roles.length ? roles.map((r) => ({ value: r.key, label: r.name })) : roleInfo.map((r) => ({ value: r.key, label: r.name })));

  /** The users API takes the role key as `role`. */
  const roleBody = (key: string): Record<string, unknown> => ({ role: key });

  async function create() {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = "A name is required.";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = "Enter a valid email address.";
    const pw = checkPassword(form.password);
    if (pw) e.password = pw;
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await api.post("admin/users", { name: form.name.trim(), email: form.email.trim(), password: form.password, ...roleBody(form.roleKey) });
      toast.success(`${form.name.trim()} can now sign in.`);
      setCreating(false);
      setForm({ name: "", email: "", password: "", roleKey: "editor" });
      list.reload();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function update(u: UserRow, body: Record<string, unknown>, msg: string) {
    setBusy(u.id);
    try {
      const res = await api.patch<UserRow>(`admin/users/${u.id}`, body);
      list.setRows((rows) => rows.map((r) => (r.id === u.id ? { ...r, ...(res && typeof res === "object" ? res : body) } : r)));
      toast.success(msg);
      list.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function changeRole(u: UserRow, key: string) {
    if (key === roleKeyOf(u, roles)) return;
    const ok = await confirm({ title: `Make ${u.name} ${roleName(key)}?`, message: roleInfo.find((r) => r.key === key)?.description, confirmLabel: "Change role", tone: "primary" });
    if (ok) await update(u, roleBody(key), `${u.name} is now ${roleName(key)}.`);
  }

  async function toggleActive(u: UserRow) {
    if (u.isActive) {
      const ok = await confirm({ title: `Deactivate ${u.name}?`, message: "They are signed out everywhere and can't sign in until reactivated. Their content and history stay.", confirmLabel: "Deactivate" });
      if (!ok) return;
    }
    await update(u, { isActive: !u.isActive }, u.isActive ? `${u.name} deactivated.` : `${u.name} reactivated.`);
  }

  async function remove(u: UserRow) {
    const ok = await confirm({ title: `Delete ${u.name}?`, message: "The account is removed and can't sign in. Audit history keeps their past actions. Prefer deactivating if they may return." });
    if (!ok) return;
    setBusy(u.id);
    try {
      await api.del(`admin/users/${u.id}`);
      toast.success("User deleted.");
      list.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Users"
        description="Who can sign in to the admin, and what their role allows."
        actions={
          <Button variant="primary" icon="plus" onClick={() => { setErrors({}); setCreating(true); }}>
            Add user
          </Button>
        }
      />

      <div className="a-card mb-6 overflow-hidden">
        <div className="border-b border-line p-3">
          <SearchInput className="w-full sm:w-72" value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search name or email…" label="Search users" />
        </div>
        {list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : list.loading && !list.rows.length ? (
          <TableSkeleton cols={5} />
        ) : !list.rows.length ? (
          <EmptyState icon="users" title={dq ? "No matching users" : "No users"} />
        ) : (
          <div className="a-table-wrap">
            <table className="a-table a-table-stack">
              <thead>
                <tr>
                  <th scope="col">User</th>
                  <th scope="col">Role</th>
                  <th scope="col">Status</th>
                  <th scope="col">Last sign-in</th>
                  <th scope="col" className="text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className={cx(list.loading && "opacity-60")}>
                {list.rows.map((u) => {
                  const self = u.id === me.id;
                  const key = roleKeyOf(u, roles);
                  return (
                    <tr key={u.id}>
                      <td>
                        <p className="font-medium text-fg">
                          {u.name} {self && <span className="text-[12px] font-normal text-muted">(you)</span>}
                        </p>
                        <p className="text-[12.5px] text-muted">{u.email}</p>
                      </td>
                      <td data-label="Role">
                        {self ? (
                          <Badge tone="gold">{roleName(key)}</Badge>
                        ) : (
                          <>
                            <label className="sr-only" htmlFor={`role-${u.id}`}>
                              Role for {u.name}
                            </label>
                            <select id={`role-${u.id}`} className="a-select w-auto min-w-[160px]" value={key} disabled={busy === u.id} onChange={(e) => changeRole(u, e.target.value)}>
                              {!key && <option value="">—</option>}
                              {roleOptions.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </>
                        )}
                      </td>
                      <td data-label="Status">
                        {u.isActive ? <Badge tone="success" dot>Active</Badge> : <Badge tone="danger" dot>Deactivated</Badge>}
                        {u.lockedUntil && new Date(u.lockedUntil) > new Date() && (
                          <>
                            <Badge tone="warn" className="ml-1.5">
                              Locked
                            </Badge>
                            <Button size="sm" variant="ghost" className="ml-1" onClick={() => update(u, { unlock: true }, `${u.name} unlocked.`)} disabled={busy === u.id}>
                              Unlock
                            </Button>
                          </>
                        )}
                      </td>
                      <td data-label="Last sign-in" className="text-[13px] text-fg-2" title={u.lastLoginAt ? formatDate(u.lastLoginAt, true) : undefined}>
                        {u.lastLoginAt ? timeAgo(u.lastLoginAt) : "Never"}
                      </td>
                      <td className="whitespace-nowrap text-right">
                        {!self && (
                          <span className="inline-flex gap-1">
                            <Button size="sm" variant={u.isActive ? "ghost" : "secondary"} onClick={() => toggleActive(u)} loading={busy === u.id}>
                              {u.isActive ? "Deactivate" : "Reactivate"}
                            </Button>
                            <Button size="sm" variant="ghost" iconOnly icon="trash" aria-label={`Delete ${u.name}`} onClick={() => remove(u)} disabled={busy === u.id} />
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={list.meta} onPage={setPage} />
      </div>

      <Card title="Roles" description="What each role can do. Permissions are defined in code and enforced by the API.">
        <div className="grid gap-4 md:grid-cols-2">
          {roleInfo.map((r) => (
            <div key={r.key} className="rounded-md border border-line bg-night-2/50 p-4">
              <p className="text-[14px] font-semibold text-fg">{r.name}</p>
              <p className="mt-0.5 text-[12.5px] text-muted">{r.description}</p>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {r.permissions.map((p) => (
                  <li key={p.key} title={p.description}>
                    <Badge>{p.key}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Add user"
        description="They sign in with this email and the initial password. Share the password privately and ask them to change it from Account."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={create} loading={saving}>
              Create user
            </Button>
          </>
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Name" value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} required data-autofocus />
            <TextInput label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} required autoComplete="off" />
          </div>
          <SelectInput
            label="Role"
            value={form.roleKey}
            onChange={(e) => setForm({ ...form, roleKey: e.target.value })}
            options={roleOptions}
            hint={roleInfo.find((r) => r.key === form.roleKey)?.description}
            error={errors.role}
          />
          <TextInput label="Initial password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} hint={PASSWORD_HINT} error={errors.password} required />
          <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
        </form>
      </Modal>
    </div>
  );
}
