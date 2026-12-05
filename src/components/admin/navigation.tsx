"use client";

import { useState } from "react";
import { api, ApiError, errorMessage } from "./api";
import { useCan } from "./context";
import { move, ReorderButtons } from "./form-parts";
import { useApi } from "./hooks";
import { Icon } from "./icons";
import { Modal, useConfirm, useToast } from "./overlay";
import type { NavigationItem, NavMenu } from "./types";
import { Badge, Button, Card, cx, EmptyState, ErrorState, Notice, PageHeader, SelectInput, Tabs, TableSkeleton, TextInput, Toggle } from "./ui";

type Draft = {
  id?: string;
  label: string;
  href: string;
  description: string;
  groupLabel: string;
  parentId: string;
  isVisible: boolean;
  isCta: boolean;
};

const emptyDraft = (parentId = ""): Draft => ({ label: "", href: "", description: "", groupLabel: "", parentId, isVisible: true, isCta: false });

function flatten(nodes: NavigationItem[], depth = 0, out: { item: NavigationItem; depth: number }[] = []) {
  for (const n of nodes) {
    out.push({ item: n, depth });
    flatten(n.children ?? [], depth + 1, out);
  }
  return out;
}

function descendantIds(n: NavigationItem, out = new Set<string>()) {
  for (const c of n.children ?? []) {
    out.add(c.id);
    descendantIds(c, out);
  }
  return out;
}

/** Replace the children list of `parentId` (null = roots) in a tree. */
function setSiblings(tree: NavigationItem[], parentId: string | null, next: NavigationItem[]): NavigationItem[] {
  if (parentId === null) return next;
  return tree.map((n) => (n.id === parentId ? { ...n, children: next } : { ...n, children: setSiblings(n.children ?? [], parentId, next) }));
}

function toOrderItems(nodes: NavigationItem[], parentId: string | null = null, out: { id: string; parentId: string | null; sortOrder: number }[] = []) {
  nodes.forEach((n, i) => {
    out.push({ id: n.id, parentId, sortOrder: i * 10 });
    toOrderItems(n.children ?? [], n.id, out);
  });
  return out;
}

export function NavigationManager({ embedded = false }: { embedded?: boolean } = {}) {
  const can = useCan();
  const writable = can("navigation.write");
  const toast = useToast();
  const confirm = useConfirm();
  const [menu, setMenu] = useState<NavMenu>("header");
  const q = useApi<NavigationItem[]>("admin/navigation", { menu });
  const [local, setLocal] = useState<{ menu: NavMenu; tree: NavigationItem[] } | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const tree = local && local.menu === menu ? local.tree : (q.data ?? []);
  const orderDirty = !!local && local.menu === menu;
  const flat = flatten(tree);

  function switchMenu(m: NavMenu) {
    if (orderDirty && !window.confirm("Discard the unsaved order changes?")) return;
    setLocal(null);
    setMenu(m);
  }

  async function saveOrder() {
    setSavingOrder(true);
    try {
      await api.put("admin/navigation/order", { items: toOrderItems(tree) });
      toast.success("Menu order saved.");
      setLocal(null);
      q.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSavingOrder(false);
    }
  }

  async function saveDraft() {
    if (!draft) return;
    const e: Record<string, string> = {};
    if (!draft.label.trim()) e.label = "A label is required.";
    if (!draft.href.trim()) e.href = "A link is required.";
    else if (!/^(https?:\/\/|\/(?!\/))/i.test(draft.href.trim())) e.href = "Use an http(s) URL or a path starting with “/”.";
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    const body = {
      label: draft.label.trim(),
      href: draft.href.trim(),
      description: draft.description.trim() || null,
      groupLabel: draft.groupLabel.trim() || null,
      parentId: draft.parentId || null,
      isVisible: draft.isVisible,
      isCta: draft.isCta,
    };
    try {
      if (draft.id) await api.patch(`admin/navigation/${draft.id}`, body);
      else await api.post("admin/navigation", { ...body, menu, sortOrder: 10000 });
      toast.success(draft.id ? "Menu item updated." : "Menu item added.");
      setDraft(null);
      setLocal(null);
      q.reload();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove(n: NavigationItem) {
    const kids = descendantIds(n).size;
    const ok = await confirm({
      title: `Delete “${n.label}”?`,
      message: kids ? `Its ${kids} nested item${kids === 1 ? "" : "s"} will be deleted too.` : "It will be removed from the menu.",
    });
    if (!ok) return;
    try {
      await api.del(`admin/navigation/${n.id}`);
      toast.success("Menu item deleted.");
      setLocal(null);
      q.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const editing = draft?.id ? flat.find((f) => f.item.id === draft.id)?.item : undefined;
  const blocked = editing ? new Set([editing.id, ...descendantIds(editing)]) : new Set<string>();
  const parentOptions = flat.filter((f) => !blocked.has(f.item.id)).map((f) => ({ value: f.item.id, label: `${"— ".repeat(f.depth)}${f.item.label}` }));

  function renderNodes(nodes: NavigationItem[], parentId: string | null, depth: number) {
    return (
      <ul className={cx(depth > 0 && "ml-5 border-l border-line pl-3")}>
        {nodes.map((n, i) => (
          <li key={n.id}>
            <div className="group flex flex-wrap items-center gap-2 rounded-md px-2 py-2 hover:bg-white/[0.025]">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cx("text-[13.5px] font-medium", n.isVisible ? "text-fg" : "text-muted line-through")}>{n.label}</span>
                  {n.isCta && <Badge tone="gold">CTA</Badge>}
                  {!n.isVisible && <Badge>Hidden</Badge>}
                  {n.groupLabel && <Badge tone="accent">{n.groupLabel}</Badge>}
                </div>
                <p className="truncate text-[12px] text-muted">
                  {n.href}
                  {n.description ? ` · ${n.description}` : ""}
                </p>
              </div>
              {writable && (
                <span className="flex items-center">
                  <ReorderButtons index={i} count={nodes.length} label={n.label} onMove={(to) => setLocal({ menu, tree: setSiblings(tree, parentId, move(nodes, i, to)) })} />
                  <Button size="sm" variant="ghost" iconOnly icon="plus" aria-label={`Add item under ${n.label}`} title="Add child" onClick={() => { setErrors({}); setDraft(emptyDraft(n.id)); }} />
                  <Button
                    size="sm"
                    variant="ghost"
                    iconOnly
                    icon="edit"
                    aria-label={`Edit ${n.label}`}
                    onClick={() => {
                      setErrors({});
                      setDraft({
                        id: n.id,
                        label: n.label,
                        href: n.href,
                        description: n.description ?? "",
                        groupLabel: n.groupLabel ?? "",
                        parentId: n.parentId ?? "",
                        isVisible: n.isVisible,
                        isCta: n.isCta,
                      });
                    }}
                  />
                  <Button size="sm" variant="ghost" iconOnly icon="trash" aria-label={`Delete ${n.label}`} onClick={() => remove(n)} />
                </span>
              )}
            </div>
            {!!n.children?.length && renderNodes(n.children, n.id, depth + 1)}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div>
      {embedded ? (
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold text-fg">Menus</h2>
            <p className="text-[12.5px] text-muted">Menu items save immediately (they are not part of the header/footer draft).</p>
          </div>
          {writable && (
            <Button variant="secondary" size="sm" icon="plus" onClick={() => { setErrors({}); setDraft(emptyDraft()); }}>
              Add menu item
            </Button>
          )}
        </div>
      ) : (
      <PageHeader
        title="Navigation"
        description="Header and footer menus of the public site. Nested items appear in dropdowns, grouped by their group label."
        actions={
          writable && (
            <Button variant="primary" icon="plus" onClick={() => { setErrors({}); setDraft(emptyDraft()); }}>
              Add item
            </Button>
          )
        }
      />
      )}
      {!writable && (
        <Notice tone="info" className="mb-5">
          Read-only: editing menus needs the navigation permission.
        </Notice>
      )}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          label="Menu"
          value={menu}
          onChange={switchMenu}
          tabs={[
            { value: "header", label: "Header" },
            { value: "footer", label: "Footer" },
          ]}
        />
        {orderDirty && (
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-[var(--a-warn)]">Order changed</span>
            <Button variant="ghost" onClick={() => setLocal(null)}>
              Discard
            </Button>
            <Button variant="primary" onClick={saveOrder} loading={savingOrder}>
              Save order
            </Button>
          </div>
        )}
      </div>
      <Card bodyClassName="p-2 sm:p-3">
        {q.error ? (
          <ErrorState error={q.error} onRetry={q.reload} />
        ) : q.loading && !q.data ? (
          <TableSkeleton cols={2} />
        ) : !tree.length ? (
          <EmptyState icon="navigation" title={`The ${menu} menu is empty`} description={writable ? "Add the first item." : undefined} />
        ) : (
          renderNodes(tree, null, 0)
        )}
      </Card>

      <Modal
        open={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.id ? "Edit menu item" : `Add ${menu} menu item`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={saveDraft} loading={saving}>
              {draft?.id ? "Save" : "Add item"}
            </Button>
          </>
        }
      >
        {draft && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void saveDraft();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput label="Label" value={draft.label} maxLength={80} onChange={(e) => setDraft({ ...draft, label: e.target.value })} error={errors.label} required data-autofocus />
              <TextInput label="Link (href)" value={draft.href} maxLength={500} onChange={(e) => setDraft({ ...draft, href: e.target.value })} error={errors.href} placeholder="/services/" required />
            </div>
            <TextInput label="Description" value={draft.description} maxLength={300} onChange={(e) => setDraft({ ...draft, description: e.target.value })} hint="Short line shown under the label in dropdowns." error={errors.description} />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectInput
                label="Parent"
                value={draft.parentId}
                onChange={(e) => setDraft({ ...draft, parentId: e.target.value })}
                placeholder="None (top level)"
                options={parentOptions}
                error={errors.parentId}
              />
              <TextInput label="Group label" value={draft.groupLabel} maxLength={80} onChange={(e) => setDraft({ ...draft, groupLabel: e.target.value })} hint="e.g. Services, Industries" error={errors.groupLabel} />
            </div>
            <Toggle label="Visible" description="Hidden items stay in the admin but not on the site." checked={draft.isVisible} onChange={(v) => setDraft({ ...draft, isVisible: v })} />
            <Toggle label="Call-to-action button" description="Rendered as a button instead of a link." checked={draft.isCta} onChange={(v) => setDraft({ ...draft, isCta: v })} />
            <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
          </form>
        )}
      </Modal>
      <p className="mt-3 flex items-center gap-1.5 text-[12px] text-muted">
        <Icon name="info" size={13} /> Use the arrows to reorder items within their level, then save the order. Change an item&apos;s parent from its edit dialog.
      </p>
    </div>
  );
}
