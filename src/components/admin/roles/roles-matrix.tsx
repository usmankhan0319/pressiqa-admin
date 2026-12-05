"use client";

import { Fragment, useMemo, useState } from "react";
import { api, errorMessage } from "../api";
import type { RbacCatalog, RbacRole } from "../cms-types";
import { useAdminUser, useCan } from "../context";
import { useApi, useUnsavedChanges } from "../hooks";
import { Icon } from "../icons";
import { useConfirm, useToast } from "../overlay";
import { Badge, Button, cx, ErrorState, Notice, PageHeader, Skeleton } from "../ui";

/* Role × permission matrix (CMS_API_CONTRACT.md §1). Rows are module.action permissions, columns are roles;
   every role column saves on its own. super_admin is locked server-side (PATCH → 403) and shown read-only. */

type Module = RbacCatalog["modules"][number];

/** "Anything you can change you can also see": the server adds <module>.view; mirror that while editing. */
function withImpliedView(perms: Set<string>, mod: Module): Set<string> {
  const view = mod.actions.find((a) => a.key === "view")?.permission;
  if (!view) return perms;
  if (mod.actions.some((a) => a.key !== "view" && perms.has(a.permission))) perms.add(view);
  return perms;
}

export function RolesMatrix() {
  const can = useCan();
  const me = useAdminUser();
  const toast = useToast();
  const confirm = useConfirm();
  const catalog = useApi<RbacCatalog>("admin/rbac/permissions");
  const roles = useApi<RbacRole[]>("admin/rbac/roles");
  const manage = can("roles.manage");
  const [edits, setEdits] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [showDeprecated, setShowDeprecated] = useState(false);

  const modules = useMemo(() => catalog.data?.modules ?? [], [catalog.data]);
  const known = useMemo(() => new Set(modules.flatMap((m) => m.actions.map((a) => a.permission))), [modules]);
  const allRoles = Array.isArray(roles.data) ? roles.data : [];
  const visible = allRoles.filter((r) => showDeprecated || !r.deprecatedFor || r.userCount > 0);
  const hiddenCount = allRoles.length - visible.length;

  const granted = (r: RbacRole) => edits[r.key] ?? r.permissions.filter((p) => known.has(p));
  const isDirty = (r: RbacRole) => {
    const e = edits[r.key];
    if (!e) return false;
    const base = r.permissions.filter((p) => known.has(p));
    return e.length !== base.length || e.some((p) => !base.includes(p));
  };
  const locked = (r: RbacRole) => r.isLocked || r.key === "super_admin";
  useUnsavedChanges(allRoles.some(isDirty) && !saving);

  function toggle(r: RbacRole, mod: Module, permission: string, action: string, on: boolean) {
    const set = new Set(granted(r));
    if (on) {
      set.add(permission);
      withImpliedView(set, mod);
    } else {
      set.delete(permission);
      // Removing "view" removes the module's other actions too; they imply it.
      if (action === "view") for (const a of mod.actions) set.delete(a.permission);
    }
    setEdits((e) => ({ ...e, [r.key]: [...set].sort() }));
  }

  function setModule(r: RbacRole, mod: Module, on: boolean) {
    const set = new Set(granted(r));
    for (const a of mod.actions) {
      if (on && (me.permissions as string[]).includes(a.permission)) set.add(a.permission);
      if (!on) set.delete(a.permission);
    }
    if (on) withImpliedView(set, mod);
    setEdits((e) => ({ ...e, [r.key]: [...set].sort() }));
  }

  async function save(r: RbacRole) {
    const next = granted(r);
    const own = me.role.key === r.key;
    const ok = await confirm({
      title: `Save ${r.name}?`,
      message: (
        <>
          {r.userCount > 0 ? `${r.userCount} user${r.userCount === 1 ? "" : "s"} with this role will be signed out and must sign in again.` : "No users have this role yet."}
          {own && <strong className="mt-2 block text-fg">This is your own role: you will be signed out too.</strong>}
        </>
      ),
      confirmLabel: "Save role",
      tone: "primary",
    });
    if (!ok) return;
    setSaving(r.key);
    try {
      const row = await api.patch<RbacRole>(`admin/rbac/roles/${r.key}`, { permissions: next });
      roles.setData((list) => (list ?? []).map((x) => (x.key === r.key ? { ...x, ...(row && typeof row === "object" ? row : { permissions: next }), customized: row?.customized ?? true } : x)));
      setEdits((e) => {
        const n = { ...e };
        delete n[r.key];
        return n;
      });
      toast.success(`${r.name} saved.`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(null);
    }
  }

  async function reset(r: RbacRole) {
    const ok = await confirm({
      title: `Reset ${r.name} to its defaults?`,
      message: `Its permissions go back to the built-in defaults.${r.userCount ? ` ${r.userCount} user${r.userCount === 1 ? "" : "s"} will be signed out.` : ""}`,
      confirmLabel: "Reset",
      tone: "danger",
    });
    if (!ok) return;
    setSaving(r.key);
    try {
      const row = await api.post<RbacRole>(`admin/rbac/roles/${r.key}/reset`);
      if (row && typeof row === "object" && "key" in row) roles.setData((list) => (list ?? []).map((x) => (x.key === r.key ? { ...x, ...row } : x)));
      else roles.reload();
      setEdits((e) => {
        const n = { ...e };
        delete n[r.key];
        return n;
      });
      toast.success(`${r.name} reset to defaults.`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(null);
    }
  }

  const error = catalog.error ?? roles.error;
  const loading = (catalog.loading && !catalog.data) || (roles.loading && !roles.data);
  const mine = new Set<string>(me.permissions as string[]);

  return (
    <div>
      <PageHeader
        title="Roles & permissions"
        description="What each role can do. Each role column saves on its own; saving signs out that role's users so the change applies immediately. Nobody can grant a permission they don't hold."
      />
      {!manage && (
        <Notice tone="info" className="mb-5">
          Read-only: changing roles needs the roles.manage permission.
        </Notice>
      )}
      {error ? (
        <div className="a-card">
          <ErrorState
            error={error}
            onRetry={() => {
              catalog.reload();
              roles.reload();
            }}
          />
        </div>
      ) : loading ? (
        <Skeleton className="h-[480px]" />
      ) : !visible.length || !modules.length ? (
        <div className="a-card p-8 text-center text-[13px] text-muted">No roles or permissions were returned.</div>
      ) : (
        <div className="a-card overflow-hidden">
          {hiddenCount > 0 && (
            <div className="flex items-center justify-end border-b border-line px-4 py-2">
              <Button size="sm" variant="ghost" onClick={() => setShowDeprecated(true)}>
                Show {hiddenCount} deprecated role{hiddenCount === 1 ? "" : "s"}
              </Button>
            </div>
          )}
          <div className="a-table-wrap max-h-[calc(100dvh-220px)] overflow-auto a-scroll-thin">
            <table className="a-table min-w-max">
              <caption className="sr-only">Permissions by role. Each checkbox grants one permission to one role.</caption>
              <thead className="sticky top-0 z-10 bg-surface">
                <tr>
                  <th scope="col" className="sticky left-0 z-20 min-w-[240px] bg-surface">
                    Permission
                  </th>
                  {visible.map((r) => (
                    <th key={r.key} scope="col" className="min-w-[132px] align-bottom !normal-case !tracking-normal">
                      <span className="block text-[13px] font-semibold text-fg">{r.name}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] font-normal text-muted">
                        {r.userCount} user{r.userCount === 1 ? "" : "s"}
                        {locked(r) && (
                          <Badge tone="gold">
                            <Icon name="lock" size={10} /> Locked
                          </Badge>
                        )}
                        {r.customized && !locked(r) && <Badge tone="accent">Edited</Badge>}
                        {!r.isSystem && <Badge>Custom</Badge>}
                        {r.deprecatedFor && <Badge tone="warn">Deprecated</Badge>}
                      </span>
                      {manage && !locked(r) && (
                        <span className="mt-2 flex flex-wrap gap-1">
                          <Button size="sm" variant={isDirty(r) ? "primary" : "secondary"} disabled={!isDirty(r) || !!saving} loading={saving === r.key} onClick={() => void save(r)}>
                            Save
                          </Button>
                          {isDirty(r) && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                setEdits((e) => {
                                  const n = { ...e };
                                  delete n[r.key];
                                  return n;
                                })
                              }
                            >
                              Undo
                            </Button>
                          )}
                          {r.isSystem && r.customized && !isDirty(r) && (
                            <Button size="sm" variant="ghost" disabled={!!saving} onClick={() => void reset(r)}>
                              Reset
                            </Button>
                          )}
                        </span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {modules.map((mod) => (
                  <Fragment key={mod.key}>
                    <tr className="bg-night-2/60">
                      <th scope="rowgroup" className="sticky left-0 z-[5] bg-night-2 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-fg-2">
                        {mod.label}
                      </th>
                      {visible.map((r) => {
                        const g = new Set(granted(r));
                        const all = mod.actions.every((a) => g.has(a.permission));
                        return (
                          <td key={r.key} className="bg-night-2">
                            {manage && !locked(r) && mod.actions.length > 1 && (
                              <button type="button" className="text-[11.5px] text-muted hover:text-fg" onClick={() => setModule(r, mod, !all)} aria-label={`${all ? "Clear" : "Grant"} all ${mod.label} permissions for ${r.name}`}>
                                {all ? "Clear all" : "All"}
                              </button>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                    {mod.actions.map((a) => (
                      <tr key={a.permission}>
                        <th scope="row" className="sticky left-0 z-[5] bg-surface text-left font-normal">
                          <span className="block text-[13px] capitalize text-fg">{a.key}</span>
                          <span className="block max-w-[280px] text-[11.5px] text-muted">{a.description}</span>
                        </th>
                        {visible.map((r) => {
                          const isLocked = locked(r);
                          const checked = isLocked ? true : granted(r).includes(a.permission);
                          const cannotGrant = !checked && !mine.has(a.permission);
                          const disabled = !manage || isLocked || cannotGrant || saving === r.key;
                          return (
                            <td key={r.key} className={cx(isDirty(r) && "bg-[color-mix(in_srgb,var(--a-accent)_5%,transparent)]")}>
                              <input
                                type="checkbox"
                                className="a-check"
                                checked={checked}
                                disabled={disabled}
                                title={isLocked ? "Super Admin always has every permission." : cannotGrant && manage ? "You can't grant a permission you don't hold." : undefined}
                                aria-label={`${r.name}: ${a.permission}`}
                                onChange={(e) => toggle(r, mod, a.permission, a.key, e.target.checked)}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
