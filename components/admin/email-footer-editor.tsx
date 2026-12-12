"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { Bold, Eye, Globe, ImagePlus, Italic, Link2, Redo2, Underline, Undo2, Unlink } from "lucide-react";
import { saveEmailFooter } from "@/app/admin/actions/email";
import { AdminForm } from "@/components/admin/admin-form";
import { Alert, Button, Checkbox, Textarea, cn } from "@/components/ui";
import { layout } from "@/lib/email/templates";

/** Uploads an image to the site's storage and returns its full web address. */
async function uploadImage(file: File) {
  const fd = new FormData();
  fd.set("file", file);
  fd.set("folder", "email");
  const res = await fetch("/api/uploads", { method: "POST", body: fd });
  const json = (await res.json().catch(() => ({}))) as { key?: string; error?: string };
  if (!res.ok || !json.key) throw new Error(json.error ?? "Upload failed");
  return `${window.location.origin}/files/${json.key}`;
}

/** Signature-style HTML (tables, inline styles) that the visual editor would flatten. */
const isComplex = (html: string) => /<(table|td|font|center)\b|\sstyle=|\sbgcolor=/i.test(html);

/**
 * WYSIWYG editor for the footer on emails to the public. Paste rich text or a
 * whole HTML signature (images included) into Visual, or raw HTML into HTML.
 * Embedded images are moved to the site's storage when saved.
 */
export function EmailFooterEditor({ html: initial, enabled, isDefault }: { html: string; enabled: boolean; isDefault: boolean }) {
  const [html, setHtml] = useState(initial);
  const [mode, setMode] = useState<"visual" | "html">(isComplex(initial) ? "html" : "visual");
  const [on, setOn] = useState(enabled);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const editorRef = useRef<Editor | null>(null);

  const insertFiles = async (editor: Editor, files: File[]) => {
    setUploadError(null);
    for (const file of files.filter((f) => f.type.startsWith("image/"))) {
      try {
        const src = await uploadImage(file);
        editor
          .chain()
          .focus()
          .setImage({ src, alt: file.name.replace(/\.[^.]+$/, "") })
          .run();
      } catch (e) {
        setUploadError((e as Error).message);
      }
    }
  };

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: false,
        codeBlock: false,
        code: false,
        blockquote: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
      }),
      Image.configure({ inline: true, allowBase64: true }),
    ],
    content: initial,
    editorProps: {
      attributes: {
        class:
          "email-footer-body min-h-28 text-sm leading-relaxed focus:outline-none [&_a]:text-green-800 [&_a]:underline [&_img]:inline-block [&_img]:max-w-full [&_p]:mb-2",
      },
      handlePaste: (_view, event) => {
        const files = [...(event.clipboardData?.files ?? [])];
        // A pasted image file (screenshot, copied picture): upload it. Pasted HTML is handled normally.
        if (files.length && !event.clipboardData?.getData("text/html")) {
          event.preventDefault();
          if (editorRef.current) void insertFiles(editorRef.current, files);
          return true;
        }
        return false;
      },
      handleDrop: (_view, event) => {
        const files = [...((event as DragEvent).dataTransfer?.files ?? [])];
        if (!files.length) return false;
        event.preventDefault();
        if (editorRef.current) void insertFiles(editorRef.current, files);
        return true;
      },
    },
    onUpdate: ({ editor }) => setHtml(editor.getHTML()),
  });
  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  const switchTo = (next: "visual" | "html") => {
    if (next === mode) return;
    if (next === "visual") {
      if (isComplex(html) && !confirm("The visual editor simplifies tables, colours and layout from pasted signatures. Switch anyway?")) return;
      editor?.commands.setContent(html);
    }
    setMode(next);
  };

  const preview = useMemo(
    () =>
      layout({
        title: "Thank you for your story",
        body: "Hello Tendai,\n\nThis is how the footer looks under an email to a visitor.\n\nThe KUZANA team",
        footer: on && html.trim() ? { html, text: "" } : undefined,
      }).html,
    [html, on],
  );

  return (
    <AdminForm action={saveEmailFooter}>
      {(state, pending) => (
        <div className="space-y-4">
          <input type="hidden" name="html" value={html} />
          <Checkbox
            name="enabled"
            checked={on}
            onChange={(e) => setOn(e.target.checked)}
            label="Add this footer to every automatic email: to visitors, exhibitors, people who fill in forms, and team alerts"
          />
          {isDefault && (
            <p className="text-xs text-muted">This is the default KUZANA footer with the partner logos. Edit it in HTML mode, or paste your own design.</p>
          )}

          <div className="grid gap-4 xl:grid-cols-2">
            <div className="min-w-0">
              <div className="mb-2 flex gap-1 text-sm font-semibold" role="tablist" aria-label="Editor mode">
                {(["visual", "html"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => switchTo(m)}
                    className={cn("rounded-[var(--radius-control)] px-3 py-1.5", mode === m ? "bg-green-900 text-white" : "text-muted hover:bg-cream-dark")}
                  >
                    {m === "visual" ? "Visual" : "HTML"}
                  </button>
                ))}
              </div>
              {mode === "visual" ? (
                <div className="overflow-hidden rounded-[var(--radius-control)] border border-line bg-white focus-within:border-green-800 focus-within:ring-2 focus-within:ring-green-800/15">
                  {editor && <Toolbar editor={editor} onImage={() => fileInput.current?.click()} />}
                  <div className="px-3.5 py-3">{editor ? <EditorContent editor={editor} /> : <div className="min-h-28" />}</div>
                  <input
                    ref={fileInput}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={(e) => {
                      if (editor && e.target.files) void insertFiles(editor, [...e.target.files]);
                      e.target.value = "";
                    }}
                  />
                </div>
              ) : (
                <Textarea
                  value={html}
                  onChange={(e) => setHtml(e.target.value)}
                  rows={14}
                  spellCheck={false}
                  className="font-mono text-xs"
                  aria-label="Footer HTML"
                  placeholder="<p>Paste your footer or email signature HTML here</p>"
                />
              )}
              <p className="mt-1.5 text-xs text-muted">
                Paste straight from Word, Outlook or a signature generator, or drop in an image. Pictures pasted inside HTML are moved to the website&apos;s
                storage when you save, so they show in Gmail and Outlook. Use PNG or JPG: Outlook can&apos;t show WebP.
              </p>
              {uploadError && <p className="mt-1 text-xs font-semibold text-danger">{uploadError}</p>}
            </div>

            <div className="min-w-0">
              <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-ink">
                <Eye className="size-4" aria-hidden /> Preview
              </p>
              <iframe title="Email preview" srcDoc={preview} sandbox="" className="h-96 w-full rounded-[var(--radius-control)] border border-line bg-white" />
            </div>
          </div>

          {state.ok === false && state.message && <Alert tone="red">{state.message}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save footer"}
            </Button>
            {!isDefault && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  if (!confirm("Clear your footer? After saving, the default KUZANA footer with the partner logos is used again.")) return;
                  setHtml("");
                  editor?.commands.setContent("");
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </div>
      )}
    </AdminForm>
  );
}

function Toolbar({ editor, onImage }: { editor: Editor; onImage: () => void }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      link: e.isActive("link"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const setLink = () => {
    const current = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link address (https://…, mailto:… or tel:…)", current ?? "https://");
    if (url === null) return;
    if (!url.trim() || url.trim() === "https://") editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else editor.chain().focus().extendMarkRange("link").setLink({ href: url.trim() }).run();
  };

  const imageFromUrl = () => {
    const src = window.prompt("Image address (https://…). Or use the upload button, or paste an image.", "https://");
    if (src && /^https?:\/\/\S+$/.test(src.trim())) editor.chain().focus().setImage({ src: src.trim() }).run();
  };

  const btn = (label: string, active: boolean, onClick: () => void, Icon: typeof Bold, disabled = false) => (
    <button
      key={label}
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "grid size-8 place-items-center rounded-[var(--radius-control)] transition-colors disabled:opacity-35",
        active ? "bg-green-900 text-white" : "text-ink hover:bg-cream-dark",
      )}
    >
      <Icon className="size-4" aria-hidden />
    </button>
  );

  return (
    <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5 border-b border-line bg-cream/60 px-1.5 py-1">
      {btn("Bold", s.bold, () => editor.chain().focus().toggleBold().run(), Bold)}
      {btn("Italic", s.italic, () => editor.chain().focus().toggleItalic().run(), Italic)}
      {btn("Underline", s.underline, () => editor.chain().focus().toggleUnderline().run(), Underline)}
      <span className="mx-1 h-5 w-px bg-line" aria-hidden />
      {btn(s.link ? "Edit link" : "Add link", s.link, setLink, Link2)}
      {s.link && btn("Remove link", false, () => editor.chain().focus().extendMarkRange("link").unsetLink().run(), Unlink)}
      {btn("Upload image", false, onImage, ImagePlus)}
      {btn("Image from a web address", false, imageFromUrl, Globe)}
      <span className="ml-auto flex">
        {btn("Undo", false, () => editor.chain().focus().undo().run(), Undo2, !s.canUndo)}
        {btn("Redo", false, () => editor.chain().focus().redo().run(), Redo2, !s.canRedo)}
      </span>
    </div>
  );
}
