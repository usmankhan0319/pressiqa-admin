"use client";

import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";
import { Button, cx } from "./ui";

/* ── focus trap + Esc ───────────────────────────── */

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';

function useDialogBehaviour(open: boolean, onClose: () => void, panel: React.RefObject<HTMLDivElement | null>) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => {
      const el = panel.current;
      if (!el) return;
      const auto = el.querySelector<HTMLElement>("[data-autofocus]") ?? el.querySelector<HTMLElement>(FOCUSABLE);
      (auto ?? el).focus();
    }, 20);
    const onKey = (e: KeyboardEvent) => {
      const el = panel.current;
      if (!el) return;
      // Only the top-most dialog reacts.
      const dialogs = document.querySelectorAll("[data-admin-dialog]");
      if (dialogs[dialogs.length - 1] !== el) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        closeRef.current();
      } else if (e.key === "Tab") {
        const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      prev?.focus?.();
    };
  }, [open, panel]);
}

const noopSubscribe = () => () => {};

function Portal({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  if (!mounted) return null;
  return createPortal(<div className="admin-root contents">{children}</div>, document.body);
}

/* ── modal ───────────────────────────── */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useDialogBehaviour(open, onClose, panel);
  const width = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" }[size];
  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6">
            <motion.div
              className="absolute inset-0 bg-[#03050a]/75"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={onClose}
              aria-hidden="true"
            />
            <motion.div
              ref={panel}
              data-admin-dialog
              role="dialog"
              aria-modal="true"
              aria-labelledby={`${id}-t`}
              aria-describedby={description ? `${id}-d` : undefined}
              tabIndex={-1}
              className={cx(
                "relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-lg border border-line-strong bg-surface shadow-[0_24px_80px_-20px_rgb(0_0_0/0.7)] outline-none sm:rounded-lg",
                width,
              )}
              initial={{ opacity: 0, y: 14, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.99 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
                <div className="min-w-0">
                  <h2 id={`${id}-t`} className="text-[15px] font-semibold text-fg">
                    {title}
                  </h2>
                  {description && (
                    <p id={`${id}-d`} className="mt-0.5 text-[12.5px] text-muted">
                      {description}
                    </p>
                  )}
                </div>
                <Button variant="ghost" size="sm" iconOnly icon="close" onClick={onClose} aria-label="Close dialog" />
              </header>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 a-scroll-thin">{children}</div>
              {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-night-2/60 px-5 py-3">{footer}</footer>}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </Portal>
  );
}

/* ── drawer (right side panel; also used for the mobile sidebar with side="left") ── */

export function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
  side = "right",
  width = "max-w-xl",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  side?: "left" | "right";
  width?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useDialogBehaviour(open, onClose, panel);
  const off = side === "right" ? "100%" : "-100%";
  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[70]">
            <motion.div
              className="absolute inset-0 bg-[#03050a]/70"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={onClose}
              aria-hidden="true"
            />
            <motion.div
              ref={panel}
              data-admin-dialog
              role="dialog"
              aria-modal="true"
              aria-labelledby={`${id}-t`}
              tabIndex={-1}
              className={cx(
                "absolute inset-y-0 flex w-full flex-col border-line-strong bg-surface shadow-[0_0_60px_-10px_rgb(0_0_0/0.7)] outline-none",
                side === "right" ? "right-0 border-l" : "left-0 border-r",
                width,
              )}
              initial={{ x: off }}
              animate={{ x: 0 }}
              exit={{ x: off }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-3.5">
                <h2 id={`${id}-t`} className="min-w-0 truncate text-[15px] font-semibold text-fg">
                  {title}
                </h2>
                <Button variant="ghost" size="sm" iconOnly icon="close" onClick={onClose} aria-label="Close panel" />
              </header>
              <div className="min-h-0 flex-1 overflow-y-auto a-scroll-thin">{children}</div>
              {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </Portal>
  );
}

/* ── toasts ───────────────────────────── */

type Toast = { id: number; tone: "success" | "error" | "info"; message: string };
type ToastApi = { success: (m: string) => void; error: (m: string) => void; info: (m: string) => void };
const ToastCtx = createContext<ToastApi | null>(null);

export function useToast() {
  const c = useContext(ToastCtx);
  if (!c) throw new Error("useToast outside ToastProvider");
  return c;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const seq = useRef(0);
  const push = useCallback((tone: Toast["tone"], message: string) => {
    const id = ++seq.current;
    setItems((x) => [...x.slice(-3), { id, tone, message }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), tone === "error" ? 7000 : 4000);
  }, []);
  const [apiValue] = useState<ToastApi>(() => ({
    success: (m) => push("success", m),
    error: (m) => push("error", m),
    info: (m) => push("info", m),
  }));
  return (
    <ToastCtx.Provider value={apiValue}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[90] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite" role="status">
        <AnimatePresence initial={false}>
          {items.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-auto flex items-start gap-2.5 rounded-md border border-line-strong bg-raised px-3.5 py-3 text-[13px] text-fg shadow-[0_12px_40px_-12px_rgb(0_0_0/0.7)]"
            >
              <Icon
                name={t.tone === "success" ? "check" : t.tone === "error" ? "alert" : "info"}
                size={15}
                className={cx("mt-[2px] shrink-0", t.tone === "success" ? "text-[var(--a-success)]" : t.tone === "error" ? "text-[var(--a-danger)]" : "text-accent-2")}
              />
              <p className="min-w-0 flex-1 break-words">{t.message}</p>
              <button
                type="button"
                className="shrink-0 rounded text-muted hover:text-fg"
                onClick={() => setItems((x) => x.filter((i) => i.id !== t.id))}
                aria-label="Dismiss notification"
              >
                <Icon name="close" size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

/* ── confirm dialog ───────────────────────────── */

type ConfirmOpts = { title: string; message?: ReactNode; confirmLabel?: string; tone?: "danger" | "primary" };
const ConfirmCtx = createContext<((o: ConfirmOpts) => Promise<boolean>) | null>(null);

export function useConfirm() {
  const c = useContext(ConfirmCtx);
  if (!c) throw new Error("useConfirm outside ConfirmProvider");
  return c;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const [confirm] = useState(() => (o: ConfirmOpts) => new Promise<boolean>((resolve) => setState({ ...o, resolve })));
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <Modal
        open={!!state}
        onClose={() => close(false)}
        title={state?.title ?? ""}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button variant={state?.tone === "primary" ? "primary" : "danger"} onClick={() => close(true)} data-autofocus>
              {state?.confirmLabel ?? "Delete"}
            </Button>
          </>
        }
      >
        <div className="text-[13.5px] text-fg-2">{state?.message ?? "This cannot be undone."}</div>
      </Modal>
    </ConfirmCtx.Provider>
  );
}
