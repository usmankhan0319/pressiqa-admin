"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ApiError, errorMessage } from "./api";
import { useCan } from "./context";
import { slugify, SLUG_RE, useApiList } from "./hooks";
import { Icon } from "./icons";
import { useConfirm, useToast } from "./overlay";

import { Button, Card, EmptyState, ErrorState, PageHeader, TableSkeleton } from "./ui";

type Row = { id: number; name: string; slug: string; description?: string | null };
type Draft = { name: string; slug: string; description: string };

function TaxonomyCard({ title, resource, noun, withDescription }: { title: string; resource: string; noun: string; withDescription?: boolean }) {
  const can = useCan();
  const writable = can("content.write");
  const toast = useToast();
  const confirm = useConfirm();
  const list = useApiList<Row>(resource, { pageSize: 100, sort: "name", order: "asc" });
  const [draft, setDraft] = useState<Draft>({ name: "", slug: "", description: "" });
  const [slugTouched, setSlugTouched] = useState(false);
  const [editing, setEditing] = useState<{ id: number } & Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const body = (d: Draft) => {
    const b: Record<string, unknown> = { name: d.name.trim() };
    if (d.slug) b.slug = d.slug;
    if (withDescription) b.description = d.description.trim() || null;
    return b;
  };
  const check = (d: Draft) => {
    const e: Record<string, string> = {};
    if (!d.name.trim()) e.name = "A name is required.";
    if (d.slug && !SLUG_RE.test(d.slug)) e.slug = "Lowercase letters, numbers and single hyphens.";
    return e;
  };

  async function create() {
    const e = check(draft);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await api.post(resource, body(draft));
      toast.success(`${noun} added.`);
      setDraft({ name: "", slug: "", description: "" });
      setSlugTouched(false);
      list.reload();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    const e = check(editing);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await api.patch(`${resource}/${editing.id}`, body(editing));
      toast.success(`${noun} updated.`);
      setEditing(null);
      list.reload();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(r: Row) {
    const ok = await confirm({ title: `Delete “${r.name}”?`, message: `Posts keep their content; they just lose this ${noun.toLowerCase()}.` });
    if (!ok) return;
    try {
      await api.del(`${resource}/${r.id}`);
      toast.success(`${noun} deleted.`);
      list.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <Card title={title} description={`${list.meta?.total ?? list.rows.length} total`}>
      {writable && (
        <form
          className="mb-4 grid gap-2 rounded-md border border-line bg-night-2/50 p-3 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <div>
            <label className="sr-only" htmlFor={`${resource}-name`}>
              New {noun.toLowerCase()} name
            </label>
            <input
              id={`${resource}-name`}
              className="a-input"
              placeholder={`New ${noun.toLowerCase()} name`}
              value={draft.name}
              maxLength={80}
              aria-invalid={errors.name && !editing ? true : undefined}
              onChange={(e) => setDraft({ ...draft, name: e.target.value, slug: slugTouched ? draft.slug : slugify(e.target.value).slice(0, 100) })}
            />
          </div>
          <div>
            <label className="sr-only" htmlFor={`${resource}-slug`}>
              Slug
            </label>
            <input
              id={`${resource}-slug`}
              className="a-input font-mono text-[13px]"
              placeholder="slug"
              value={draft.slug}
              maxLength={100}
              aria-invalid={errors.slug && !editing ? true : undefined}
              onChange={(e) => {
                setSlugTouched(true);
                setDraft({ ...draft, slug: e.target.value.toLowerCase() });
              }}
            />
          </div>
          <Button type="submit" variant="primary" icon="plus" loading={busy && !editing}>
            Add
          </Button>
          {withDescription && (
            <div className="sm:col-span-3">
              <label className="sr-only" htmlFor={`${resource}-desc`}>
                Description
              </label>
              <input id={`${resource}-desc`} className="a-input" placeholder="Description (optional)" value={draft.description} maxLength={1000} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            </div>
          )}
          {!editing && (errors.name || errors.slug || errors.description) && <p className="a-error sm:col-span-3">{errors.name ?? errors.slug ?? errors.description}</p>}
        </form>
      )}
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : list.loading && !list.rows.length ? (
        <TableSkeleton rows={4} cols={2} />
      ) : !list.rows.length ? (
        <EmptyState icon="tag" title={`No ${title.toLowerCase()} yet`} />
      ) : (
        <ul className="divide-y divide-line">
          {list.rows.map((r) =>
            editing?.id === r.id ? (
              <li key={r.id} className="space-y-2 py-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <input className="a-input" aria-label="Name" value={editing.name} maxLength={80} onChange={(e) => setEditing({ ...editing, name: e.target.value })} aria-invalid={errors.name ? true : undefined} />
                  <input className="a-input font-mono text-[13px]" aria-label="Slug" value={editing.slug} maxLength={100} onChange={(e) => setEditing({ ...editing, slug: e.target.value.toLowerCase() })} aria-invalid={errors.slug ? true : undefined} />
                </div>
                {withDescription && <input className="a-input" aria-label="Description" placeholder="Description" value={editing.description} maxLength={1000} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />}
                {(errors.name || errors.slug || errors.description) && <p className="a-error">{errors.name ?? errors.slug ?? errors.description}</p>}
                <p className="text-[12px] text-muted">Changing the slug changes the category/tag URL.</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="primary" onClick={saveEdit} loading={busy}>
                    Save
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => { setEditing(null); setErrors({}); }}>
                    Cancel
                  </Button>
                </div>
              </li>
            ) : (
              <li key={r.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium text-fg">{r.name}</p>
                  <p className="truncate text-[12px] text-muted">
                    <span className="font-mono">{r.slug}</span>
                    {r.description ? ` · ${r.description}` : ""}
                  </p>
                </div>
                {writable && (
                  <span className="flex shrink-0">
                    <Button size="sm" variant="ghost" iconOnly icon="edit" aria-label={`Edit ${r.name}`} onClick={() => { setErrors({}); setEditing({ id: r.id, name: r.name, slug: r.slug, description: r.description ?? "" }); }} />
                    <Button size="sm" variant="ghost" iconOnly icon="trash" aria-label={`Delete ${r.name}`} onClick={() => remove(r)} />
                  </span>
                )}
              </li>
            ),
          )}
        </ul>
      )}
    </Card>
  );
}

export function TaxonomyManager() {
  return (
    <div>
      <Link href="/admin/blog/" className="mb-2 inline-flex items-center gap-1 text-[12.5px] text-muted hover:text-fg">
        <Icon name="chevronLeft" size={13} /> Blog
      </Link>
      <PageHeader title="Categories & tags" description="Organise blog posts. Tags can also be created on the fly from a post." />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <TaxonomyCard title="Categories" noun="Category" resource="admin/blog-categories" withDescription />
        <TaxonomyCard title="Tags" noun="Tag" resource="admin/blog-tags" />
      </div>
    </div>
  );
}

