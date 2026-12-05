"use client";

import Link from "next/link";
import { useState } from "react";
import { useAdminUser, useCan } from "./context";
import { formatDate, timeAgo, useApi } from "./hooks";
import { Icon, type IconName } from "./icons";
import type { DashboardData } from "./types";
import { ButtonLink, Card, EmptyState, ErrorState, LeadStatusBadge, Notice, PageHeader, Skeleton, StatusBadge } from "./ui";

const CONTENT_PATH: Record<string, string> = {
  page: "/admin/pages/",
  service: "/admin/services/",
  publication: "/admin/publications/",
  case_study: "/admin/case-studies/",
  blog_post: "/admin/blog/",
};
const CONTENT_LABEL: Record<string, string> = { page: "Page", service: "Service", publication: "Publication", case_study: "Case study", blog_post: "Blog post" };
const LEAD_LABEL: Record<string, string> = { contact: "Contact", featured: "Get Featured", newsletter: "Newsletter" };

function Tile({ label, value, sub, href, icon }: { label: string; value: number; sub?: string; href?: string; icon: IconName }) {
  const body = (
    <>
      <div className="flex items-center justify-between">
        <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-muted">{label}</p>
        <Icon name={icon} size={15} className="text-muted/80" />
      </div>
      <p className="mt-3 font-display text-[40px] leading-none text-fg tabular-nums">{value.toLocaleString()}</p>
      {sub && <p className="mt-2 text-[12.5px] text-gold">{sub}</p>}
    </>
  );
  return href ? (
    <Link href={href} className="a-card block p-4 transition-colors hover:border-line-strong">
      {body}
    </Link>
  ) : (
    <div className="a-card p-4">{body}</div>
  );
}

function ViewsChart({ data }: { data: { date: string; views: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 160;
  const pad = { t: 10, r: 4, b: 22, l: 4 };
  const max = Math.max(1, ...data.map((d) => d.views));
  const bw = (W - pad.l - pad.r) / Math.max(1, data.length);
  const total = data.reduce((a, d) => a + d.views, 0);
  const h = hover !== null ? data[hover] : null;
  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <p className="text-[12.5px] text-muted" aria-live="polite">
          {h ? (
            <>
              <span className="text-fg">{h.views.toLocaleString()}</span> views on {formatDate(`${h.date}T12:00:00Z`)}
            </>
          ) : (
            <>
              <span className="text-fg">{total.toLocaleString()}</span> views in {data.length} days
            </>
          )}
        </p>
        <p className="text-[11.5px] text-muted">Peak {max.toLocaleString()}/day</p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-40 w-full" role="img" aria-label={`Page views per day for the last ${data.length} days, ${total} in total`} preserveAspectRatio="none">
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1={pad.l} x2={W - pad.r} y1={pad.t + (H - pad.t - pad.b) * (1 - f)} y2={pad.t + (H - pad.t - pad.b) * (1 - f)} stroke="rgb(255 255 255 / 0.05)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        ))}
        {data.map((d, i) => {
          const bh = ((H - pad.t - pad.b) * d.views) / max;
          const x = pad.l + i * bw;
          return (
            <g key={d.date} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={x} y={pad.t} width={bw} height={H - pad.t - pad.b} fill="transparent" />
              <rect
                x={x + bw * 0.18}
                y={H - pad.b - Math.max(bh, d.views ? 1.5 : 0)}
                width={bw * 0.64}
                height={Math.max(bh, d.views ? 1.5 : 0)}
                rx={1.5}
                fill={hover === i ? "var(--a-accent-2)" : "color-mix(in srgb, var(--a-gold) 70%, transparent)"}
              >
                <title>{`${d.date}: ${d.views} views`}</title>
              </rect>
            </g>
          );
        })}
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="rgb(255 255 255 / 0.12)" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-muted">
        <span>{data[0] && formatDate(`${data[0].date}T12:00:00Z`)}</span>
        <span>{data.at(-1) && formatDate(`${data.at(-1)!.date}T12:00:00Z`)}</span>
      </div>
    </div>
  );
}

export function Dashboard({ denied }: { denied?: boolean }) {
  const user = useAdminUser();
  const can = useCan();
  const { data, error, loading, reload } = useApi<DashboardData>("admin/dashboard");
  const first = user.name.split(/\s+/)[0];

  const actions = (
    <>
      {can("content.write") && (
        <>
          <ButtonLink href="/admin/blog/new/" icon="plus" variant="primary">
            New post
          </ButtonLink>
          <ButtonLink href="/admin/case-studies/new/" icon="plus">
            New case study
          </ButtonLink>
        </>
      )}
      {can("leads.read") && (
        <ButtonLink href="/admin/leads/?status=new" icon="leads">
          View new leads
        </ButtonLink>
      )}
    </>
  );

  return (
    <div>
      <PageHeader eyebrow="Overview" title={`Welcome back, ${first}`} description="What is happening across the site and your pipeline." actions={actions} />
      {denied && (
        <Notice tone="warn" className="mb-6">
          You do not have permission to open that page. Ask an administrator if you need access.
        </Notice>
      )}

      {error ? (
        <div className="a-card">
          <ErrorState error={error} onRetry={reload} />
        </div>
      ) : loading || !data ? (
        <div className="space-y-6" aria-busy="true">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-[118px]" />
            ))}
          </div>
          <Skeleton className="h-64" />
        </div>
      ) : (
        <DashboardBody data={data} />
      )}
    </div>
  );
}

function DashboardBody({ data }: { data: DashboardData }) {
  const can = useCan();
  const L = data.leads;
  const C = data.content;
  const leadsTotal = L ? (L.contact?.total ?? 0) + (L.featured?.total ?? 0) : null;
  const leadsNew = L ? (L.contact?.new ?? 0) + (L.featured?.new ?? 0) : 0;
  const leadsHref = can("leads.read") ? "/admin/leads/" : undefined;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {leadsTotal !== null && <Tile label="Leads" value={leadsTotal} sub={leadsNew ? `${leadsNew} new` : "No new leads"} href={leadsHref} icon="leads" />}
        {L?.contact && <Tile label="Contact submissions" value={L.contact.total} sub={L.contact.new ? `${L.contact.new} new` : undefined} href={leadsHref && "/admin/leads/?tab=contact"} icon="mail" />}
        {L?.featured && <Tile label="Get Featured applications" value={L.featured.total} sub={L.featured.new ? `${L.featured.new} new` : undefined} href={leadsHref && "/admin/leads/?tab=featured"} icon="star" />}
        {typeof data.subscribers === "number" && <Tile label="Subscribers" value={data.subscribers} sub={L?.newsletter?.new ? `${L.newsletter.new} not yet contacted` : undefined} href={leadsHref && "/admin/leads/?tab=newsletter"} icon="users" />}
        {typeof C?.publishedPosts === "number" && <Tile label="Published articles" value={C.publishedPosts} href="/admin/blog/" icon="blog" />}
        {typeof C?.publishedServices === "number" && <Tile label="Services" value={C.publishedServices} sub="live" href="/admin/services/" icon="service" />}
        {typeof C?.publishedCaseStudies === "number" && <Tile label="Case studies" value={C.publishedCaseStudies} sub="live" href="/admin/case-studies/" icon="caseStudy" />}
        {typeof C?.drafts === "number" && <Tile label="Drafts" value={C.drafts} sub="across content types" icon="edit" />}
      </div>

      {data.pageViews && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Card title="Page views" description={`Last ${data.pageViews.days} days · first-party, cookie-less`}>
            {data.pageViews.total === 0 ? <EmptyState icon="overview" title="No page views recorded yet" description="Views appear here as visitors browse the public site." /> : <ViewsChart data={data.pageViews.perDay} />}
          </Card>
          <Card title="Top pages" description={`Last ${data.pageViews.days} days`} bodyClassName="p-0">
            {data.pageViews.topPaths.length === 0 ? (
              <p className="px-5 py-8 text-center text-[13px] text-muted">No data yet.</p>
            ) : (
              <ol>
                {data.pageViews.topPaths.map((t) => {
                  const pct = (t.views / Math.max(1, data.pageViews!.topPaths[0].views)) * 100;
                  return (
                    <li key={t.path} className="relative border-b border-line px-5 py-2.5 last:border-b-0">
                      <span className="absolute inset-y-1 left-0 bg-[color-mix(in_srgb,var(--a-gold)_8%,transparent)]" style={{ width: `${pct}%` }} aria-hidden="true" />
                      <span className="relative flex items-center justify-between gap-3 text-[13px]">
                        <span className="min-w-0 truncate font-mono text-[12.5px] text-fg-2">{t.path}</span>
                        <span className="shrink-0 tabular-nums text-fg">{t.views.toLocaleString()}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        {data.recentLeads && (
          <Card title="Recent leads" actions={<ButtonLink href="/admin/leads/" size="sm" variant="ghost">All leads</ButtonLink>} bodyClassName="p-0">
            {data.recentLeads.length === 0 ? (
              <p className="px-5 py-8 text-center text-[13px] text-muted">No leads yet.</p>
            ) : (
              <ul>
                {data.recentLeads.map((l) => (
                  <li key={`${l.type}-${l.id}`}>
                    <Link href={`/admin/leads/?tab=${l.type}&id=${l.id}`} className="flex items-center gap-3 border-b border-line px-5 py-3 hover:bg-white/[0.02]">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-medium text-fg">{l.name || l.email}</p>
                        <p className="truncate text-[12px] text-muted">
                          {LEAD_LABEL[l.type] ?? l.type} · {l.email} · {timeAgo(l.createdAt)}
                        </p>
                      </div>
                      <LeadStatusBadge status={l.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {data.recentContent && (
          <Card title="Recently updated content" bodyClassName="p-0">
            {data.recentContent.length === 0 ? (
              <p className="px-5 py-8 text-center text-[13px] text-muted">No content yet.</p>
            ) : (
              <ul>
                {data.recentContent.map((c) => (
                  <li key={`${c.type}-${c.id}`}>
                    <Link href={`${CONTENT_PATH[c.type] ?? "/admin/"}${c.id}/`} className="flex items-center gap-3 border-b border-line px-5 py-3 hover:bg-white/[0.02]">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-medium text-fg">{c.title}</p>
                        <p className="truncate text-[12px] text-muted">
                          {CONTENT_LABEL[c.type] ?? c.type} · {timeAgo(c.updatedAt)}
                        </p>
                      </div>
                      <StatusBadge status={c.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>

      {data.recentActivity && (
        <Card title="Activity" actions={<ButtonLink href="/admin/audit/" size="sm" variant="ghost">Audit log</ButtonLink>}>
          {data.recentActivity.length === 0 ? (
            <p className="py-4 text-center text-[13px] text-muted">No activity yet.</p>
          ) : (
            <ol className="relative ml-1.5 border-l border-line">
              {data.recentActivity.map((a) => (
                <li key={a.id} className="relative pb-4 pl-5 last:pb-0">
                  <span className="absolute -left-[4.5px] top-1.5 size-2 rounded-full border border-[var(--a-gold)] bg-night" aria-hidden="true" />
                  <p className="text-[13px] text-fg">
                    <span className="font-medium">{a.actorName ?? "System"}</span> <span className="text-fg-2">{a.summary ?? `${a.action} ${a.entityType}`}</span>
                  </p>
                  <p className="text-[11.5px] text-muted">
                    <span className="font-mono">{a.action}</span> · {formatDate(a.createdAt, true)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Card>
      )}
    </div>
  );
}
