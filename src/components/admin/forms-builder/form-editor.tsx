"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { api, ApiError, errorMessage } from "../api";
import { FIELD_TYPES, type CmsForm, type DraftState, type FieldType, type FormField, type Revision } from "../cms-types";
import { useCan } from "../context";
import { formatDate, useApi, useUnsavedChanges } from "../hooks";
import { Icon } from "../icons";
import { useConfirm, useToast } from "../overlay";
import { DraftNotice, WorkflowBar } from "../revisions";
import { SortableList } from "../sortable";
import { Badge, Button, ButtonLink, Card, ErrorState, Notice, Skeleton, StatusBadge, TextArea, TextInput, Toggle } from "../ui";
import { FieldCard } from "./field-editor";
import { cleanDraft, DEFAULT_SETTINGS, errAt, FIELD_TYPE_LABEL, FORM_KEY_RE, newField, normalizeForm, PURPOSE_LABEL, validateDraft, type FormDraft } from "./shared";

const LIVE = new Set(["published", "scheduled"]);

type FormSnapshot = Partial<Pick<CmsForm, "name" | "fields" | "settings">>;

export function FormEditor({ id }: { id: string }) {
  const isNew = id === "new";
  const q = useApi<unknown>(isNew ? null : `admin/forms/${id}`);
  // Open draft (revisions API). Editors work on live forms through it; publishers publish it.
  const d = useApi<DraftState<FormSnapshot>>(isNew ? null : "admin/revisions/draft", { entityType: "form", entityId: id });
  const [gen, setGen] = useState(0);
  if (isNew) return <FormEditorBody initial={null} draftRev={null} draftError={null} onReload={() => {}} />;
  if (q.error)
    return (
      <div className="a-card">
        <ErrorState error={q.error} onRetry={q.reload} />
      </div>
    );
  if (q.loading || !q.data || (d.loading && !d.error))
    return (
      <div aria-busy="true">
        <Skeleton className="mb-3 h-3 w-24" />
        <Skeleton className="mb-8 h-9 w-80" />
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <Skeleton className="h-96" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  const form = normalizeForm(q.data);
  const rev = d.data?.draft ?? null;
  // Show the open draft's content over the live row.
  const merged: CmsForm = rev?.data ? { ...form, ...rev.data, fields: rev.data.fields ?? form.fields, settings: rev.data.settings ?? form.settings } : form;
  return (
    <FormEditorBody
      key={`${form.id}-${gen}`}
      initial={merged}
      draftRev={rev}
      draftError={d.error}
      onReload={() => {
        q.reload();
        d.reload();
        setGen((g) => g + 1);
      }}
    />
  );
}

const toDraft = (f: CmsForm | null): FormDraft =>
  f ? { key: f.key, name: f.name, purpose: f.purpose, fields: f.fields, settings: f.settings } : { key: "", name: "", purpose: "custom", fields: [], settings: { ...DEFAULT_SETTINGS } };

function FormEditorBody({ initial, draftRev, draftError, onReload }: { initial: CmsForm | null; draftRev: Revision | null; draftError: Error | null; onReload: () => void }) {
  const can = useCan();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const isNew = !initial;
  const [record, setRecord] = useState<CmsForm | null>(initial);
  const [draft, setDraft] = useState<FormDraft>(() => toDraft(initial));
  const [saved, setSaved] = useState<string>(() => JSON.stringify(cleanDraft(toDraft(initial))));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [keyTouched, setKeyTouched] = useState(!isNew);

  const status = record?.status ?? "draft";
  const live = LIVE.has(status);
  const canPublish = can("forms.publish");
  // Draft mode: an open draft exists, or the form is live and this user can't change live forms directly.
  // Changes then go into the revision draft (name, fields, settings) and need publishing.
  const draftMode = !isNew && !draftError && (!!draftRev || (live && !canPublish));
  const canWrite = isNew ? can("forms.create") : can("forms.edit") && (draftMode || !live || canPublish);
  const [openDraft, setOpenDraft] = useState<Revision | null>(draftRev);
  const canDelete = !isNew && can("forms.delete") && draft.purpose === "custom";
  const dirty = useMemo(() => JSON.stringify(cleanDraft(draft)) !== saved, [draft, saved]);
  useUnsavedChanges(dirty && !saving);

  const setField = (i: number, f: FormField) => setDraft((d) => ({ ...d, fields: d.fields.map((x, j) => (j === i ? f : x)) }));
  const setSettings = (p: Partial<FormDraft["settings"]>) => setDraft((d) => ({ ...d, settings: { ...d.settings, ...p } }));
  const toggleOpen = (fid: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(fid)) n.delete(fid);
      else n.add(fid);
      return n;
    });

  function addField(type: FieldType) {
    const f = newField(
      type,
      draft.fields.map((x) => x.key),
    );
    setDraft((d) => ({ ...d, fields: [...d.fields, f] }));
    setOpen((s) => new Set(s).add(f.id));
  }

  function accept(res: unknown) {
    const next = normalizeForm(res);
    setRecord(next);
    const d = toDraft(next);
    setDraft(d);
    setSaved(JSON.stringify(cleanDraft(d)));
    return next;
  }

  async function save(): Promise<boolean> {
    const clean = cleanDraft(draft);
    const local = validateDraft(clean);
    if (Object.keys(local).length) {
      setErrors(local);
      // Open the fields that have problems so the messages are visible.
      setOpen((s) => {
        const n = new Set(s);
        clean.fields.forEach((f, i) => {
          if (Object.keys(local).some((k) => k.startsWith(`fields.${i}.`))) n.add(f.id);
        });
        return n;
      });
      toast.error("Some fields need attention.");
      return false;
    }
    setErrors({});
    setSaving(true);
    try {
      if (draftMode && record) {
        const rev = await api.put<Revision>("admin/revisions/draft", { entityType: "form", entityId: record.id, data: { name: clean.name, fields: clean.fields, settings: clean.settings } });
        if (rev && typeof rev === "object" && "id" in rev) setOpenDraft(rev);
        setSaved(JSON.stringify(clean));
        toast.success(canPublish ? "Draft saved. Publish it to make it live." : "Draft saved. A publisher can now publish it.");
        return true;
      }
      if (isNew) {
        const res = await api.post<unknown>("admin/forms", { key: clean.key, name: clean.name, purpose: "custom", fields: clean.fields, settings: clean.settings });
        const next = accept(res);
        toast.success("Form created as a draft.");
        if (next.id) router.replace(`/admin/forms/${next.id}/`);
      } else {
        const before = JSON.parse(saved) as FormDraft;
        const body: Record<string, unknown> = {};
        for (const k of ["key", "name", "fields", "settings"] as const) if (JSON.stringify(clean[k]) !== JSON.stringify(before[k])) body[k] = clean[k];
        const res = await api.patch<unknown>(`admin/forms/${record!.id}`, body);
        if (res && typeof res === "object") accept(res);
        else setSaved(JSON.stringify(clean));
        toast.success("Changes saved.");
      }
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setErrors(e.fieldErrors);
      if (e instanceof ApiError && e.status === 409) setErrors((x) => ({ ...x, ...e.fieldErrors, key: e.fieldErrors.key ?? e.message }));
      toast.error(errorMessage(e));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(enabled: boolean) {
    if (!record) return;
    if (enabled && dirty) {
      const ok = await confirm({ title: "Enable with unsaved changes?", message: "Enabling publishes the last saved version. Your unsaved edits stay in the editor until you save them.", confirmLabel: "Enable", tone: "primary" });
      if (!ok) return;
    }
    setStatusBusy(true);
    try {
      const res = await api.patch<unknown>(`admin/forms/${record.id}`, { status: enabled ? "published" : "draft" });
      const next = res && typeof res === "object" ? normalizeForm(res) : { ...record, status: enabled ? "published" : "draft" };
      setRecord((r) => (r ? { ...r, status: next.status, updatedAt: next.updatedAt || r.updatedAt } : r));
      toast.success(enabled ? "Form enabled. It accepts submissions now." : "Form disabled. It no longer accepts submissions.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setStatusBusy(false);
    }
  }

  async function remove() {
    if (!record) return;
    const ok = await confirm({ title: "Delete this form?", message: "The form stops working on the site. Pages that embed it fall back to the default contact form." });
    if (!ok) return;
    try {
      await api.del(`admin/forms/${record.id}`);
      setSaved(JSON.stringify(cleanDraft(draft)));
      toast.success("Form deleted.");
      router.replace("/admin/forms/");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const fieldErrorCount = Object.keys(errors).length;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link href="/admin/forms/" className="mb-2 inline-flex items-center gap-1 text-[12.5px] text-muted hover:text-fg">
            <Icon name="chevronLeft" size={13} /> Forms
          </Link>
          <h1 className="truncate font-display text-[30px] leading-[1.1] text-fg sm:text-[34px]">{isNew ? "New form" : draft.name || "Edit form"}</h1>
          {record?.updatedAt && <p className="mt-1 text-[12px] text-muted">Last saved {formatDate(record.updatedAt, true)}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dirty && <span className="text-[12px] text-[var(--a-warn)]">Unsaved changes</span>}
          {!isNew && can("leads.view") && (
            <ButtonLink href={`/admin/forms/${record!.id}/submissions/`} icon="leads">
              Submissions
            </ButtonLink>
          )}
          {canDelete && (
            <Button variant="danger" icon="trash" onClick={remove}>
              Delete
            </Button>
          )}
          {canWrite && !draftMode && (
            <Button type="submit" variant="primary" loading={saving} disabled={!dirty && !isNew}>
              {isNew ? "Create form" : "Save changes"}
            </Button>
          )}
        </div>
      </div>

      {!isNew && record && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-night-2 px-4 py-3">
          <p className="text-[12.5px] text-muted">
            {draftMode
              ? "Changes are saved as a draft. Visitors keep using the live form until the draft is published."
              : "Drafts: changes to this form save directly. Use History to see or restore earlier versions."}
          </p>
          <WorkflowBar entityType="form" entityId={record.id} draft={openDraft} dirty={dirty && draftMode} saving={saving} onSaveDraft={save} onChanged={onReload} preview={false} />
        </div>
      )}
      {draftMode && <DraftNotice draft={openDraft} />}
      {draftError && !isNew && (
        <Notice tone="warn" className="mb-5">
          Could not load the form&apos;s draft ({draftError.message}). Saving edits the form directly.
        </Notice>
      )}

      {!canWrite && (
        <Notice tone="info" className="mb-5">
          {isNew
            ? "Read-only: creating forms needs the forms.create permission."
            : live && can("forms.edit")
              ? "This form is live. Changing a live form needs the forms.publish permission."
              : "Read-only: your role can view forms but not edit them."}
        </Notice>
      )}
      {fieldErrorCount > 0 && (
        <Notice tone="danger" className="mb-5">
          <span role="alert">
            Please fix:{" "}
            {Object.entries(errors)
              .slice(0, 4)
              .map(([k, v]) => `${k} – ${v}`)
              .join("; ")}
            {fieldErrorCount > 4 ? ` (+${fieldErrorCount - 4} more)` : ""}
          </span>
        </Notice>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card
          title="Fields"
          description="Drag the handle, use the arrow buttons, or focus the handle and press Space then ↑/↓ to reorder."
          className="min-w-0"
          actions={
            draft.fields.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setOpen((s) => (s.size ? new Set() : new Set(draft.fields.map((f) => f.id))))}>
                {open.size ? "Collapse all" : "Expand all"}
              </Button>
            )
          }
        >
          <fieldset disabled={!canWrite} className="min-w-0 space-y-4">
            {errors.fields && <Notice tone="danger">{errors.fields}</Notice>}
            {draft.fields.length === 0 ? (
              <p className="rounded-md border border-dashed border-line px-4 py-8 text-center text-[13px] text-muted">No fields yet. Add the first one below.</p>
            ) : (
              <SortableList
                label="Form fields"
                items={draft.fields}
                disabled={!canWrite}
                getKey={(f) => f.id}
                getLabel={(f, i) => f.label || f.key || `Field ${i + 1}`}
                onReorder={(fields) => setDraft((d) => ({ ...d, fields }))}
                renderItem={(f, i, handle, st) => (
                  <FieldCard
                    field={f}
                    index={i}
                    count={draft.fields.length}
                    purpose={draft.purpose}
                    open={open.has(f.id)}
                    onToggle={() => toggleOpen(f.id)}
                    onChange={(nf) => setField(i, nf)}
                    onMove={(to) =>
                      setDraft((d) => {
                        const fields = d.fields.slice();
                        const [x] = fields.splice(i, 1);
                        fields.splice(to, 0, x);
                        return { ...d, fields };
                      })
                    }
                    onRemove={() => setDraft((d) => ({ ...d, fields: d.fields.filter((_, j) => j !== i) }))}
                    onDuplicate={() => {
                      const fresh = newField(f.type, draft.fields.map((x) => x.key));
                      const copy: FormField = { ...f, options: f.options.map((o) => ({ ...o })), validation: { ...f.validation }, id: fresh.id, key: fresh.key, label: `${f.label} (copy)` };
                      setDraft((d) => ({ ...d, fields: [...d.fields.slice(0, i + 1), copy, ...d.fields.slice(i + 1)] }));
                      setOpen((s) => new Set(s).add(copy.id));
                    }}
                    handle={handle}
                    errors={errors}
                    disabled={!canWrite}
                    picked={st.picked}
                  />
                )}
              />
            )}
            {canWrite && (
              <div className="border-t border-line pt-4">
                <p className="a-label">Add a field</p>
                <div className="flex flex-wrap gap-1.5">
                  {FIELD_TYPES.map((t) => (
                    <Button key={t} size="sm" icon="plus" onClick={() => addField(t)} disabled={draft.fields.length >= 60}>
                      {FIELD_TYPE_LABEL[t]}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </fieldset>
        </Card>

        <div className="min-w-0 space-y-6">
          <Card title="Form">
            <fieldset disabled={!canWrite} className="min-w-0 space-y-4">
              <TextInput
                label="Name"
                value={draft.name}
                maxLength={120}
                required
                error={errors.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setDraft((d) => ({ ...d, name, key: !keyTouched && isNew ? name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) : d.key }));
                }}
              />
              <TextInput
                label="Key"
                value={draft.key}
                maxLength={80}
                required
                readOnly={draft.purpose !== "custom" || draftMode}
                error={errors.key ?? (draft.key && !FORM_KEY_RE.test(draft.key) ? "Lowercase letters, numbers, hyphens or underscores." : undefined)}
                hint={draft.purpose !== "custom" ? "Core forms keep their key." : draftMode ? "The key can't change in a draft. Publish first, then edit the key directly." : `Public endpoint: /api/v1/forms/${draft.key || "<key>"}/. Changing it breaks embeds that use the old key.`}
                onChange={(e) => {
                  setKeyTouched(true);
                  setDraft((d) => ({ ...d, key: e.target.value.toLowerCase() }));
                }}
              />
            </fieldset>
            <div className="mt-4 space-y-3 border-t border-line pt-4">
              <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                Purpose <Badge>{PURPOSE_LABEL[draft.purpose]}</Badge>
                <span className="ml-2">Status</span> <StatusBadge status={status} />
              </div>
              {isNew ? (
                <p className="text-[12px] text-muted">New forms are created disabled (draft). Enable the form after saving.</p>
              ) : (
                <Toggle
                  label="Enabled"
                  description={canPublish ? "Accepts submissions on the public site." : "Enabling or disabling needs the forms.publish permission."}
                  checked={live}
                  disabled={!canPublish || statusBusy}
                  onChange={(v) => void setStatus(v)}
                />
              )}
              {draft.purpose !== "custom" && (
                <p className="text-[12px] text-muted">
                  Submissions of this form go to <Link className="text-accent-2 hover:underline" href={`/admin/leads/?tab=${draft.purpose}`}>Leads → {PURPOSE_LABEL[draft.purpose]}</Link>. Extra fields are kept with each lead.
                </p>
              )}
            </div>
          </Card>

          <Card title="After submitting" description="What the visitor sees.">
            <fieldset disabled={!canWrite} className="min-w-0 space-y-4">
              <TextInput label="Submit button label" value={draft.settings.submitLabel} maxLength={60} required error={errors["settings.submitLabel"]} onChange={(e) => setSettings({ submitLabel: e.target.value })} />
              <TextInput label="Success title" value={draft.settings.successTitle} maxLength={120} required error={errors["settings.successTitle"]} onChange={(e) => setSettings({ successTitle: e.target.value })} />
              <TextArea label="Success message" rows={3} value={draft.settings.successMessage} maxLength={1000} required error={errors["settings.successMessage"]} onChange={(e) => setSettings({ successMessage: e.target.value })} />
            </fieldset>
          </Card>

          <Card title="Notifications" description="Who hears about each new submission.">
            <fieldset disabled={!canWrite} className="min-w-0 space-y-4">
              <TextArea
                label="Notify emails"
                rows={3}
                value={draft.settings.notifyEmails.join("\n")}
                error={errAt(errors, "settings.notifyEmails")}
                hint="One address per line."
                onChange={(e) => setSettings({ notifyEmails: e.target.value.split(/[\n,]/).map((x) => x.trimStart()) })}
              />
              <TextInput
                label="Webhook URL"
                type="url"
                value={draft.settings.notifyWebhook ?? ""}
                placeholder="https://"
                error={errors["settings.notifyWebhook"]}
                hint="https only. The server refuses URLs that resolve to private addresses."
                onChange={(e) => setSettings({ notifyWebhook: e.target.value || null })}
              />
            </fieldset>
            {can("settings.view") && (
              <p className="mt-3 text-[12px] text-muted">
                For routing by lead type, form or status, use{" "}
                <Link href="/admin/notification-rules/" className="text-accent-2 hover:underline">
                  notification rules
                </Link>
                .
              </p>
            )}
          </Card>
        </div>
      </div>
    </form>
  );
}
