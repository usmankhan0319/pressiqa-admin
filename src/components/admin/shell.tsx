"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "./api";
import { useAdminUser, useCan } from "./context";
import { Icon, type IconName } from "./icons";
import { Drawer, useToast } from "./overlay";
import { siteHref } from "./site-url";
import type { Permission } from "./types";
import { cx } from "./ui";

type NavItem = { href: string; label: string; icon: IconName; perm?: Permission; exact?: boolean };
type NavGroup = { label: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  { label: "Overview", items: [{ href: "/admin/", label: "Dashboard", icon: "overview", exact: true }] },
  {
    label: "Content",
    items: [
      { href: "/admin/pages/", label: "Pages", icon: "page", perm: "content.read" },
      { href: "/admin/services/", label: "Services", icon: "service", perm: "content.read" },
      { href: "/admin/publications/", label: "Publications", icon: "publication", perm: "content.read" },
      { href: "/admin/case-studies/", label: "Case Studies", icon: "caseStudy", perm: "content.read" },
      { href: "/admin/testimonials/", label: "Testimonials", icon: "testimonial", perm: "content.read" },
      { href: "/admin/blog/", label: "Blog", icon: "blog", perm: "content.read" },
      { href: "/admin/faqs/", label: "FAQs", icon: "faq", perm: "content.read" },
    ],
  },
  {
    label: "Leads",
    items: [
      { href: "/admin/leads/", label: "Leads", icon: "leads", perm: "leads.read" },
      { href: "/admin/notification-rules/", label: "Notification Rules", icon: "bell", perm: "settings.view" },
    ],
  },
  { label: "Media", items: [{ href: "/admin/media/", label: "Media Library", icon: "media", perm: "media.read" }] },
  {
    label: "Site",
    items: [
      { href: "/admin/forms/", label: "Forms", icon: "form", perm: "forms.view" },
      { href: "/admin/navigation/", label: "Navigation", icon: "navigation", perm: "content.read" },
      { href: "/admin/settings/", label: "Settings", icon: "settings", perm: "settings.read" },
      { href: "/admin/config/", label: "Configuration", icon: "toggle", perm: "settings.view" },
    ],
  },
  {
    label: "Appearance",
    items: [
      { href: "/admin/theme/", label: "Theme Studio", icon: "palette", perm: "theme.view" },
      { href: "/admin/appearance/header-footer/", label: "Header & Footer", icon: "layout", perm: "theme.view" },
      { href: "/admin/appearance/animation/", label: "Animation", icon: "sparkle", perm: "theme.view" },
    ],
  },
  {
    label: "Admin",
    items: [
      { href: "/admin/users/", label: "Users", icon: "users", perm: "users.manage" },
      { href: "/admin/roles/", label: "Roles & Permissions", icon: "lock", perm: "roles.view" },
      { href: "/admin/audit/", label: "Audit Log", icon: "audit", perm: "audit.read" },
    ],
  },
];

const CRUMB_LABELS: Record<string, string> = {
  pages: "Pages",
  services: "Services",
  publications: "Publications",
  "case-studies": "Case Studies",
  testimonials: "Testimonials",
  blog: "Blog",
  taxonomy: "Categories & Tags",
  faqs: "FAQs",
  leads: "Leads",
  contact: "Contact",
  featured: "Get Featured",
  newsletter: "Newsletter",
  media: "Media Library",
  navigation: "Navigation",
  settings: "Settings",
  users: "Users",
  audit: "Audit Log",
  account: "Account",
  new: "New",
  builder: "Page Builder",
  theme: "Theme Studio",
  appearance: "Appearance",
  "header-footer": "Header & Footer",
  animation: "Animation",
  forms: "Forms",
  submissions: "Submissions",
  roles: "Roles & Permissions",
  config: "Configuration",
  "notification-rules": "Notification Rules",
};

function isActive(pathname: string, item: NavItem) {
  const p = pathname.endsWith("/") ? pathname : `${pathname}/`;
  return item.exact ? p === item.href : p.startsWith(item.href);
}

function SidebarNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const can = useCan();
  return (
    <nav aria-label="Admin" className="flex-1 overflow-y-auto px-2.5 py-3 a-scroll-thin">
      {NAV.map((g) => {
        const items = g.items.filter((i) => !i.perm || can(i.perm));
        if (!items.length) return null;
        return (
          <div key={g.label} className="mb-4">
            {!collapsed && <p className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted/80">{g.label}</p>}
            {collapsed && <div className="mx-2.5 mb-2 h-px bg-line" aria-hidden="true" />}
            <ul className="space-y-0.5">
              {items.map((item) => {
                const active = isActive(pathname, item);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      className={cx(
                        "group relative flex h-9 items-center gap-2.5 rounded-md text-[13.5px] transition-colors",
                        collapsed ? "justify-center px-0" : "px-2.5",
                        active ? "bg-[color-mix(in_srgb,var(--a-accent)_13%,transparent)] text-fg" : "text-fg-2 hover:bg-white/[0.04] hover:text-fg",
                      )}
                    >
                      {active && <span className="absolute inset-y-2 left-0 w-[2px] rounded-full bg-[var(--a-accent)]" aria-hidden="true" />}
                      <Icon name={item.icon} size={16} className={active ? "text-accent-2" : "text-muted group-hover:text-fg-2"} />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                      {collapsed && <span className="sr-only">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <Link href="/admin/" className="flex h-14 shrink-0 items-center gap-2.5 border-b border-line px-4" aria-label="Pressiqa admin home">
      <span className="grid size-7 shrink-0 place-items-center rounded-[5px] border border-[color-mix(in_srgb,var(--a-gold)_45%,transparent)] font-display text-[17px] leading-none text-gold">P</span>
      {!collapsed && (
        <span className="flex items-baseline gap-2">
          <span className="font-display text-[20px] leading-none text-fg">Pressiqa</span>
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted">CMS</span>
        </span>
      )}
    </Link>
  );
}

function Breadcrumbs() {
  const pathname = usePathname();
  const parts = pathname.replace(/^\/admin\/?/, "").split("/").filter(Boolean);
  const crumbs: { href: string; label: string }[] = [{ href: "/admin/", label: "Admin" }];
  let acc = "/admin";
  for (const p of parts) {
    acc += `/${p}`;
    const label = CRUMB_LABELS[p] ?? (/^[0-9a-f-]{8,}$/i.test(p) || /^\d+$/.test(p) ? "Edit" : decodeURIComponent(p));
    crumbs.push({ href: `${acc}/`, label });
  }
  if (parts.length === 0) crumbs.push({ href: "/admin/", label: "Dashboard" });
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-[13px]">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={c.href + i} className={cx("flex min-w-0 items-center gap-1.5", !last && i > 0 && "hidden sm:flex")}>
              {i > 0 && <Icon name="chevronRight" size={12} className="shrink-0 text-muted/70" />}
              {last ? (
                <span aria-current="page" className="truncate font-medium text-fg">
                  {c.label}
                </span>
              ) : (
                <Link href={c.href} className="truncate text-muted hover:text-fg">
                  {c.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function UserMenu() {
  const user = useAdminUser();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function signOut() {
    setBusy(true);
    try {
      await api.post("auth/logout", {}, { redirectOn401: false });
    } catch {
      // Session may already be gone; continue to the login page either way.
    }
    toast.info("Signed out.");
    router.replace("/admin/login/");
    router.refresh();
  }

  const initials = user.name
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-9 items-center gap-2.5 rounded-md pl-1 pr-2 hover:bg-white/[0.04]"
      >
        <span className="grid size-7 place-items-center rounded-full border border-line-strong bg-raised text-[11px] font-semibold text-gold-2">{initials || "?"}</span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block max-w-[160px] truncate text-[13px] font-medium text-fg">{user.name}</span>
          <span className="block text-[11px] text-muted">{user.role.name}</span>
        </span>
        <Icon name="chevronDown" size={14} className="text-muted" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-50 w-60 overflow-hidden rounded-md border border-line-strong bg-raised py-1 shadow-[0_16px_40px_-12px_rgb(0_0_0/0.7)]">
          <div className="border-b border-line px-3.5 py-2.5">
            <p className="truncate text-[13px] font-medium text-fg">{user.name}</p>
            <p className="truncate text-[12px] text-muted">{user.email}</p>
          </div>
          <Link role="menuitem" href="/admin/account/" onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-3.5 py-2 text-[13px] text-fg-2 hover:bg-white/[0.05] hover:text-fg">
            <Icon name="user" size={15} /> Account
          </Link>
          <a role="menuitem" href={siteHref("/")} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 px-3.5 py-2 text-[13px] text-fg-2 hover:bg-white/[0.05] hover:text-fg">
            <Icon name="external" size={15} /> View website
          </a>
          <button
            role="menuitem"
            type="button"
            onClick={signOut}
            disabled={busy}
            className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-fg-2 hover:bg-white/[0.05] hover:text-fg disabled:opacity-50"
          >
            <Icon name="logout" size={15} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

const COLLAPSE_KEY = "pq-admin-sidebar-collapsed";

export function AdminShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    // Restore the user's sidebar preference after hydration.
    const saved = window.localStorage.getItem(COLLAPSE_KEY) === "1";
    if (saved) {
      const t = setTimeout(() => setCollapsed(true), 0);
      return () => clearTimeout(t);
    }
  }, []);

  const toggle = () =>
    setCollapsed((c) => {
      window.localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      return !c;
    });

  return (
    <div className="flex min-h-dvh">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded focus:bg-fg focus:px-3 focus:py-2 focus:text-night">
        Skip to content
      </a>
      <aside
        className={cx(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-night-2 transition-[width] duration-200 motion-reduce:transition-none lg:flex",
          collapsed ? "w-[64px]" : "w-[236px]",
        )}
      >
        <Brand collapsed={collapsed} />
        <SidebarNav collapsed={collapsed} />
        <div className="border-t border-line p-2.5">
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className={cx("flex h-8 w-full items-center gap-2.5 rounded-md text-[12.5px] text-muted hover:bg-white/[0.04] hover:text-fg", collapsed ? "justify-center" : "px-2.5")}
          >
            <Icon name="sidebar" size={15} />
            {!collapsed && "Collapse"}
          </button>
        </div>
      </aside>

      <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} title="Menu" side="left" width="max-w-[280px]">
        <SidebarNav collapsed={false} onNavigate={() => setMobileOpen(false)} />
      </Drawer>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-line bg-night/90 px-4 backdrop-blur-[2px] sm:px-6">
          <button type="button" className="a-btn a-btn-ghost a-btn-icon lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu" aria-expanded={mobileOpen}>
            <Icon name="menu" size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <Breadcrumbs />
          </div>
          <UserMenu />
        </header>
        <main id="admin-main" className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-[1320px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
