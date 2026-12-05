"use client";

import { useId, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { move } from "./form-parts";
import { Icon } from "./icons";
import { cx } from "./ui";

/**
 * Accessible reorderable list: native drag-and-drop for pointer users, plus a keyboard
 * alternative on the grip handle (Space/Enter to pick up, ↑/↓ to move, Space/Enter to drop, Esc to cancel).
 * Moves are announced in a polite live region.
 */
export function SortableList<T>({
  items,
  getKey,
  getLabel,
  onReorder,
  renderItem,
  disabled,
  className,
  label,
}: {
  items: T[];
  getKey: (item: T, index: number) => string;
  getLabel: (item: T, index: number) => string;
  onReorder: (next: T[]) => void;
  renderItem: (item: T, index: number, handle: ReactNode, state: { dragging: boolean; picked: boolean }) => ReactNode;
  disabled?: boolean;
  className?: string;
  label: string;
}) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [picked, setPicked] = useState<{ key: string; from: number } | null>(null);
  const [announce, setAnnounce] = useState("");
  const handles = useRef(new Map<string, HTMLButtonElement>());
  const helpId = useId();

  const focusKey = (key: string) => setTimeout(() => handles.current.get(key)?.focus(), 0);

  function onKey(e: KeyboardEvent<HTMLButtonElement>, item: T, index: number) {
    if (disabled) return;
    const key = getKey(item, index);
    const name = getLabel(item, index);
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (picked?.key === key) {
        setPicked(null);
        setAnnounce(`${name} dropped at position ${index + 1} of ${items.length}.`);
      } else {
        setPicked({ key, from: index });
        setAnnounce(`${name} picked up. Use the up and down arrow keys to move, Space to drop, Escape to cancel.`);
      }
      return;
    }
    if (e.key === "Escape" && picked?.key === key) {
      e.preventDefault();
      onReorder(move(items, index, picked.from));
      setAnnounce(`Move cancelled. ${name} is back at position ${picked.from + 1}.`);
      setPicked(null);
      focusKey(key);
      return;
    }
    if ((e.key === "ArrowUp" || e.key === "ArrowDown") && (picked?.key === key || e.altKey)) {
      e.preventDefault();
      const to = e.key === "ArrowUp" ? index - 1 : index + 1;
      if (to < 0 || to >= items.length) return;
      onReorder(move(items, index, to));
      setAnnounce(`${name} moved to position ${to + 1} of ${items.length}.`);
      focusKey(key);
    }
  }

  function onDrop(e: DragEvent, to: number) {
    e.preventDefault();
    if (dragIndex === null || dragIndex === to) return reset();
    const name = getLabel(items[dragIndex], dragIndex);
    onReorder(move(items, dragIndex, to));
    setAnnounce(`${name} moved to position ${to + 1} of ${items.length}.`);
    reset();
  }
  const reset = () => {
    setDragIndex(null);
    setOverIndex(null);
  };

  return (
    <>
      <ul className={cx("space-y-2", className)} aria-label={label}>
        {items.map((item, i) => {
          const key = getKey(item, i);
          const isPicked = picked?.key === key;
          const handle = (
            <button
              type="button"
              ref={(el) => {
                if (el) handles.current.set(key, el);
                else handles.current.delete(key);
              }}
              className={cx(
                "grid size-8 shrink-0 cursor-grab place-items-center rounded-md text-muted hover:bg-white/[0.05] hover:text-fg active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40",
                isPicked && "bg-[color-mix(in_srgb,var(--a-accent)_18%,transparent)] text-fg",
              )}
              aria-label={`Reorder ${getLabel(item, i)}. Position ${i + 1} of ${items.length}.`}
              aria-pressed={isPicked}
              aria-describedby={helpId}
              disabled={disabled}
              onKeyDown={(e) => onKey(e, item, i)}
              onBlur={() => {
                if (isPicked) setPicked(null);
              }}
            >
              <Icon name="grip" size={16} />
            </button>
          );
          return (
            <li
              key={key}
              draggable={!disabled}
              onDragStart={(e) => {
                // Only start a drag from the handle area or the row itself, not from inputs inside it.
                const t = e.target as HTMLElement;
                if (t.closest("input,textarea,select,[contenteditable=true]")) return e.preventDefault();
                setDragIndex(i);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", key);
              }}
              onDragOver={(e) => {
                if (dragIndex === null) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (overIndex !== i) setOverIndex(i);
              }}
              onDragLeave={() => setOverIndex((o) => (o === i ? null : o))}
              onDrop={(e) => onDrop(e, i)}
              onDragEnd={reset}
              className={cx(
                "relative rounded-md transition-shadow",
                dragIndex === i && "opacity-50",
                overIndex === i && dragIndex !== null && dragIndex !== i && "shadow-[0_0_0_2px_var(--a-accent)]",
              )}
            >
              {renderItem(item, i, handle, { dragging: dragIndex === i, picked: isPicked })}
            </li>
          );
        })}
      </ul>
      <p id={helpId} className="sr-only">
        Drag to reorder, or focus the handle and press Space to pick up, arrow keys to move, Space to drop. Alt plus arrow keys moves directly.
      </p>
      <p className="sr-only" aria-live="polite" role="status">
        {announce}
      </p>
    </>
  );
}
