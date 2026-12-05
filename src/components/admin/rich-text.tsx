"use client";

import Image from "@tiptap/extension-image";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "./icons";
import { MediaPicker } from "./media";
import { Modal } from "./overlay";
import { Button, cx, Field } from "./ui";

function ToolButton({ icon, label, active, disabled, onClick, text }: { icon?: IconName; label: string; active?: boolean; disabled?: boolean; onClick: () => void; text?: string }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={cx(
        "grid h-8 min-w-8 place-items-center rounded-[5px] px-1.5 text-[12.5px] font-semibold transition-colors disabled:opacity-40",
        active ? "bg-[color-mix(in_srgb,var(--a-accent)_18%,transparent)] text-accent-2" : "text-fg-2 hover:bg-white/[0.06] hover:text-fg",
      )}
    >
      {icon ? <Icon name={icon} size={15} /> : text}
    </button>
  );
}

function Toolbar({ editor, onImage, onLink }: { editor: Editor; onImage: () => void; onLink: () => void }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      ul: e.isActive("bulletList"),
      ol: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      link: e.isActive("link"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();
  return (
    <div role="toolbar" aria-label="Formatting" className="sticky top-14 z-10 flex flex-wrap items-center gap-0.5 border-b border-line bg-surface px-1.5 py-1">
      <ToolButton text="H2" label="Heading 2" active={s.h2} onClick={() => c().toggleHeading({ level: 2 }).run()} />
      <ToolButton text="H3" label="Heading 3" active={s.h3} onClick={() => c().toggleHeading({ level: 3 }).run()} />
      <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
      <ToolButton icon="bold" label="Bold" active={s.bold} onClick={() => c().toggleBold().run()} />
      <ToolButton icon="italic" label="Italic" active={s.italic} onClick={() => c().toggleItalic().run()} />
      <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
      <ToolButton icon="listUl" label="Bullet list" active={s.ul} onClick={() => c().toggleBulletList().run()} />
      <ToolButton icon="listOl" label="Numbered list" active={s.ol} onClick={() => c().toggleOrderedList().run()} />
      <ToolButton icon="quote" label="Quote" active={s.quote} onClick={() => c().toggleBlockquote().run()} />
      <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
      <ToolButton icon="link" label={s.link ? "Edit link" : "Add link"} active={s.link} onClick={onLink} />
      <ToolButton icon="image" label="Insert image" onClick={onImage} />
      <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
      <ToolButton icon="undo" label="Undo" disabled={!s.canUndo} onClick={() => c().undo().run()} />
      <ToolButton icon="redo" label="Redo" disabled={!s.canRedo} onClick={() => c().redo().run()} />
    </div>
  );
}

/** TipTap editor for HTML bodies (blog posts, legal pages). The server sanitizes on save. */
export function RichTextEditor({
  label,
  value,
  onChange,
  hint,
  error,
  disabled,
  placeholder = "Start writing…",
}: {
  label: string;
  value: string;
  onChange: (html: string) => void;
  hint?: string;
  error?: string;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [picker, setPicker] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [href, setHref] = useState("");
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  const lastEmitted = useRef(value);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        codeBlock: false,
        link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer" } },
      }),
      Image.configure({ inline: false }),
    ],
    content: value || "",
    editorProps: {
      attributes: { class: "a-prose", "aria-label": label, role: "textbox", "aria-multiline": "true", "data-placeholder": placeholder },
    },
    onUpdate: ({ editor: e }) => {
      const html = e.isEmpty ? "" : e.getHTML();
      lastEmitted.current = html;
      onChangeRef.current(html);
    },
  });

  // Load external value changes (e.g. after the record is fetched) without clobbering typing.
  useEffect(() => {
    if (!editor) return;
    if (value !== lastEmitted.current) {
      lastEmitted.current = value;
      editor.commands.setContent(value || "", { emitUpdate: false });
    }
  }, [value, editor]);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [disabled, editor]);

  function openLink() {
    if (!editor) return;
    setHref((editor.getAttributes("link").href as string | undefined) ?? "");
    setLinkOpen(true);
  }
  function applyLink() {
    if (!editor) return;
    const v = href.trim();
    if (!v) editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else if (/^(https?:|mailto:|tel:|\/|#)/i.test(v)) editor.chain().focus().extendMarkRange("link").setLink({ href: v }).run();
    else editor.chain().focus().extendMarkRange("link").setLink({ href: `https://${v}` }).run();
    setLinkOpen(false);
  }

  return (
    <Field label={label} hint={hint} error={error}>
      <div className={cx("overflow-hidden rounded-md border bg-night-2", error ? "border-[var(--a-danger)]" : "border-line-strong", disabled && "opacity-70")}>
        {editor && !disabled && <Toolbar editor={editor} onImage={() => setPicker(true)} onLink={openLink} />}
        {editor ? <EditorContent editor={editor} /> : <div className="a-prose text-muted">Loading editor…</div>}
      </div>
      <MediaPicker
        open={picker}
        onClose={() => setPicker(false)}
        onSelect={(src, asset) => editor?.chain().focus().setImage({ src, alt: asset?.altText ?? "" }).run()}
      />
      <Modal
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        title="Link"
        size="sm"
        footer={
          <>
            {editor?.isActive("link") && (
              <Button
                variant="ghost"
                onClick={() => {
                  setHref("");
                  editor.chain().focus().extendMarkRange("link").unsetLink().run();
                  setLinkOpen(false);
                }}
              >
                Remove link
              </Button>
            )}
            <Button variant="primary" onClick={applyLink}>
              Apply
            </Button>
          </>
        }
      >
        <Field label="URL" htmlFor="rte-link" hint="https://…, /internal-path/, mailto: or tel:">
          <input
            id="rte-link"
            data-autofocus
            className="a-input"
            value={href}
            onChange={(e) => setHref(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              }
            }}
          />
        </Field>
      </Modal>
    </Field>
  );
}
