"use client";

import { useState } from "react";
import { api, ApiError, errorMessage } from "../api";
import type { CrmLeadType, NotificationAction, NotificationRule } from "../cms-types";
import { useCan } from "../context";
import { formatDate, useApi, useApiList } from "../hooks";
import { Modal, useConfirm, useToast } from "../overlay";
import { Badge, Button, EmptyState, ErrorState, Notice, PageHeader, SelectInput, TableSkeleton, TextArea, TextInput, Toggle } from "../ui";
import { LEAD_STATUS_LABEL, LEAD_STATUSES, type LeadStatus } from "../types";

const TRIGGER_LABEL: Record<NotificationRule["trigger"], string> = {
  "lead.created": "New lead",
  "lead.status_changed": "Status changed",
};
const LEAD_TYPE_LABEL: Record<CrmLeadType, string> = { contact: "Contact", featured: "Get Featured", newsletter: "Newsletter", form: "Custom form" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Draft = Omit<NotificationRule, "id" | "createdAt" | "updatedAt"> & { id?: string };
const EMPTY: Draft = { name: "", enabled: true, trigger: "lead.created", filter: {}, actions: [{ type: "email", to: [] }] };

function summarizeFilter(f: NotificationRule["filter"]) {
  const parts: string[] = [];
  if (f?.leadType) parts.push(LEAD_TYPE_LABEL[f.leadType] ?? f.leadType);
  if (f?.formKey) parts.push(`form “${f.formKey}”`);
  if (f?.status) parts.push(`status ${LEAD_STATUS_LABEL[f.status] ?? f.status}`);
  return parts.length ? parts.join(" · ") : "All leads";
}

export function NotificationRulesManager() {
  const can = useCan();
  const toast = useToast();
  const confirm = useConfirm();
  const writable = can("settings.manage");
  const list = useApiList<NotificationRule>("admin/notification-rules", {});
  const [editing, setEditing] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function toggle(r: NotificationRule, enabled: boolean) {
    setBusy(r.id);
    try {
      const row = await api.patch<NotificationRule>(`admin/notification-rules/${r.id}`, { enabled });
      list.setRows((rows) => rows.map((x) => (x.id === r.id ? { ...x, ...(row && typeof row === "object" ? row : {}), enabled } : x)));
      toast.success(enabled ? "Rule enabled." : "Rule disabled.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function remove(r: NotificationRule) {
    const ok = await confirm({ title: `Delete “${r.name}”?`, message: "Leads will no longer trigger this rule." });
    if (!ok) return;
    try {
      await api.del(`admin/notification-rules/${r.id}`);
      list.setRows((rows) => rows.filter((x) => x.id !== r.id));
      toast.success("Rule deleted.");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <div>
      <PageHeader
        title="Notification rules"
        description="Email people or call a webhook when a lead arrives or changes status. Rules run right after the change; failures are recorded on the lead's activity timeline."
        actions={
          writable ? (
            <Button variant="primary" icon="plus" onClick={() => setEditing({ ...EMPTY, actions: [{ type: "email", to: [] }] })}>
              New rule
            </Button>
          ) : undefined
        }
      />
      {!writable && (
        <Notice tone="info" className="mb-5">
          Read-only: changing notification rules needs the settings.manage permission.
        </Notice>
      )}
      <div className="a-card overflow-hidden">
        {list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : list.loading && !list.rows.length ? (
          <TableSkeleton cols={5} />
        ) : !list.rows.length ? (
          <EmptyState
            icon="bell"
            title="No notification rules yet"
            description="Without rules, only the lead notification emails in Settings and each form's own notify list are used."
            action={
              writable ? (
                <Button variant="primary" icon="plus" onClick={() => setEditing({ ...EMPTY, actions: [{ type: "email", to: [] }] })}>
                  New rule
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="a-table-wrap">
            <table className="a-table a-table-stack">
              <thead>
                <tr>
                  <th scope="col">Rule</th>
                  <th scope="col">When</th>
                  <th scope="col">Applies to</th>
                  <th scope="col">Actions</th>
                  <th scope="col">Enabled</th>
                  <th scope="col">
                    <span className="sr-only">Row actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className="font-medium text-fg">{r.name}</span>
                      {r.updatedAt && <span className="block text-[11.5px] text-muted">Updated {formatDate(r.updatedAt)}</span>}
                    </td>
                    <td data-label="When">
                      <Badge tone="accent">{TRIGGER_LABEL[r.trigger] ?? r.trigger}</Badge>
                    </td>
                    <td data-label="Applies to" className="text-fg-2">
                      {summarizeFilter(r.filter)}
                    </td>
                    <td data-label="Actions" className="max-w-[300px] text-fg-2">
                      {(r.actions ?? []).map((a, i) => (
                        <span key={i} className="block truncate">
                          {a.type === "email" ? `Email ${a.to.join(", ")}` : `Webhook ${a.url}`}
                        </span>
                      ))}
                    </td>
                    <td data-label="Enabled">
                      <Toggle label={<span className="sr-only">Enable {r.name}</span>} checked={r.enabled} disabled={!writable || busy === r.id} onChange={(v) => void toggle(r, v)} />
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <span className="inline-flex gap-1">
                        <Button size="sm" variant="ghost" icon={writable ? "edit" : "eye"} onClick={() => setEditing({ ...r, filter: { ...r.filter }, actions: r.actions.map((a) => ({ ...a })) as NotificationAction[] })}>
                          {writable ? "Edit" : "View"}
                        </Button>
                        {writable && <Button size="sm" variant="ghost" iconOnly icon="trash" aria-label={`Delete ${r.name}`} onClick={() => void remove(r)} />}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editing && (
        <RuleEditor
          initial={editing}
          writable={writable}
          onClose={() => setEditing(null)}
          onSaved={(row, isNew) => {
            if (isNew) list.reload();
            else list.setRows((rows) => rows.map((x) => (x.id === row.id ? { ...x, ...row } : x)));
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function RuleEditor({ initial, writable, onClose, onSaved }: { initial: Draft; writable: boolean; onClose: () => void; onSaved: (r: NotificationRule, isNew: boolean) => void }) {
  const can = useCan();
  const toast = useToast();
  const [d, setD] = useState<Draft>(initial);
  const [emailText, setEmailText] = useState<string[]>(() => initial.actions.map((a) => (a.type === "email" ? a.to.join("\n") : "")));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const forms = useApi<{ id: string; key: string; name: string; purpose: string }[]>(can("forms.view") ? "admin/forms" : null);
  const isNew = !initial.id;

  const setAction = (i: number, a: NotificationAction) => setD((x) => ({ ...x, actions: x.actions.map((y, j) => (j === i ? a : y)) }));

  function build(): { body: Omit<Draft, "id">; errors: Record<string, string> } {
    const e: Record<string, string> = {};
    const actions: NotificationAction[] = d.actions.map((a, i) =>
      a.type === "email"
        ? {
            type: "email",
            to: (emailText[i] ?? "")
              .split(/[\n,]/)
              .map((x) => x.trim())
              .filter(Boolean),
          }
        : { type: "webhook", url: a.url.trim() },
    );
    if (!d.name.trim()) e.name = "A name is required.";
    if (!actions.length) e.actions = "Add at least one action.";
    actions.forEach((a, i) => {
      if (a.type === "email") {
        if (!a.to.length) e[`actions.${i}.to`] = "Add at least one email address.";
        const bad = a.to.find((m) => !EMAIL_RE.test(m));
        if (bad) e[`actions.${i}.to`] = `“${bad}” is not a valid email address.`;
      } else if (!/^https:\/\/\S+$/i.test(a.url)) e[`actions.${i}.url`] = "Must be an https:// URL.";
    });
    const filter: NotificationRule["filter"] = {};
    if (d.filter.leadType) filter.leadType = d.filter.leadType;
    if (d.filter.formKey?.trim()) filter.formKey = d.filter.formKey.trim();
    if (d.filter.status) filter.status = d.filter.status;
    return { body: { name: d.name.trim(), enabled: d.enabled, trigger: d.trigger, filter, actions }, errors: e };
  }

  async function save() {
    const { body, errors: e } = build();
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const row = isNew ? await api.post<NotificationRule>("admin/notification-rules", body) : await api.patch<NotificationRule>(`admin/notification-rules/${initial.id}`, body);
      toast.success(isNew ? "Rule created." : "Rule saved.");
      onSaved({ ...(body as NotificationRule), id: initial.id ?? "", ...(row && typeof row === "object" ? row : {}) }, isNew);
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) setErrors(err.fieldErrors);
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const lt = d.filter.leadType;
  const customForms = (Array.isArray(forms.data) ? forms.data : []).filter((f) => !lt || (lt === "form" ? f.purpose === "custom" : f.purpose === lt));

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={isNew ? "New notification rule" : writable ? "Edit notification rule" : "Notification rule"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {writable ? "Cancel" : "Close"}
          </Button>
          {writable && (
            <Button variant="primary" onClick={() => void save()} loading={saving}>
              {isNew ? "Create rule" : "Save rule"}
            </Button>
          )}
        </>
      }
    >
      <fieldset disabled={!writable} className="min-w-0 space-y-5">
        {Object.keys(errors).length > 0 && (
          <Notice tone="danger">
            <span role="alert">{Object.values(errors)[0]}</span>
          </Notice>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Name" value={d.name} maxLength={120} required error={errors.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
          <SelectInput
            label="When"
            value={d.trigger}
            error={errors.trigger}
            onChange={(e) => setD({ ...d, trigger: e.target.value as NotificationRule["trigger"] })}
            options={(Object.keys(TRIGGER_LABEL) as NotificationRule["trigger"][]).map((t) => ({ value: t, label: TRIGGER_LABEL[t] }))}
          />
        </div>
        <Toggle label="Enabled" checked={d.enabled} onChange={(enabled) => setD({ ...d, enabled })} description="Disabled rules are kept but never run." />

        <fieldset>
          <legend className="a-label">Only for</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <SelectInput
              label="Lead type"
              value={d.filter.leadType ?? ""}
              placeholder="Any lead type"
              error={errors["filter.leadType"]}
              onChange={(e) => setD({ ...d, filter: { ...d.filter, leadType: (e.target.value || undefined) as CrmLeadType | undefined } })}
              options={(Object.keys(LEAD_TYPE_LABEL) as CrmLeadType[]).map((t) => ({ value: t, label: LEAD_TYPE_LABEL[t] }))}
            />
            {customForms.length > 0 ? (
              <SelectInput
                label="Form"
                value={d.filter.formKey ?? ""}
                placeholder="Any form"
                error={errors["filter.formKey"]}
                onChange={(e) => setD({ ...d, filter: { ...d.filter, formKey: e.target.value || undefined } })}
                options={[
                  ...customForms.map((f) => ({ value: f.key, label: f.name })),
                  ...(d.filter.formKey && !customForms.some((f) => f.key === d.filter.formKey) ? [{ value: d.filter.formKey, label: d.filter.formKey }] : []),
                ]}
              />
            ) : (
              <TextInput label="Form key" value={d.filter.formKey ?? ""} placeholder="Any form" error={errors["filter.formKey"]} onChange={(e) => setD({ ...d, filter: { ...d.filter, formKey: e.target.value || undefined } })} />
            )}
            <SelectInput
              label={d.trigger === "lead.status_changed" ? "New status" : "Status"}
              value={d.filter.status ?? ""}
              placeholder="Any status"
              error={errors["filter.status"]}
              onChange={(e) => setD({ ...d, filter: { ...d.filter, status: (e.target.value || undefined) as LeadStatus | undefined } })}
              options={LEAD_STATUSES.map((x) => ({ value: x, label: LEAD_STATUS_LABEL[x] }))}
            />
          </div>
        </fieldset>

        <fieldset>
          <legend className="a-label">Then</legend>
          {errors.actions && <p className="a-error mb-2">{errors.actions}</p>}
          <div className="space-y-3">
            {d.actions.map((a, i) => (
              <div key={i} className="flex flex-col gap-2 rounded-md border border-line bg-night-2/50 p-3 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  {a.type === "email" ? (
                    <TextArea
                      label="Email to"
                      rows={2}
                      value={emailText[i] ?? ""}
                      error={errors[`actions.${i}.to`] ?? Object.entries(errors).find(([k]) => k.startsWith(`actions.${i}.to.`))?.[1]}
                      hint="One address per line."
                      onChange={(e) => setEmailText((t) => Object.assign([...t], { [i]: e.target.value }))}
                    />
                  ) : (
                    <TextInput
                      label="Webhook URL"
                      type="url"
                      value={a.url}
                      placeholder="https://"
                      error={errors[`actions.${i}.url`]}
                      hint="https only; must resolve to a public address. Receives the lead as JSON."
                      onChange={(e) => setAction(i, { type: "webhook", url: e.target.value })}
                    />
                  )}
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  iconOnly
                  icon="trash"
                  className="self-end sm:mt-6 sm:self-start"
                  aria-label={`Remove action ${i + 1}`}
                  onClick={() => {
                    setD((x) => ({ ...x, actions: x.actions.filter((_, j) => j !== i) }));
                    setEmailText((t) => t.filter((_, j) => j !== i));
                  }}
                />
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                icon="mail"
                disabled={d.actions.length >= 10}
                onClick={() => {
                  setD((x) => ({ ...x, actions: [...x.actions, { type: "email", to: [] }] }));
                  setEmailText((t) => [...t, ""]);
                }}
              >
                Add email
              </Button>
              <Button
                size="sm"
                icon="link"
                disabled={d.actions.length >= 10}
                onClick={() => {
                  setD((x) => ({ ...x, actions: [...x.actions, { type: "webhook", url: "" }] }));
                  setEmailText((t) => [...t, ""]);
                }}
              >
                Add webhook
              </Button>
            </div>
          </div>
        </fieldset>
      </fieldset>
    </Modal>
  );
}
