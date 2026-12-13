"use client";

import { Link } from "@/lib/navigation";
import { useRouter } from "@/lib/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useBreadcrumb } from "@/components/breadcrumbs";
import { Icon } from "@/components/icon";
import { Loading, Spinner } from "@/components/loading";
import { type CiteTarget, NoteEditor, type NoteEditorHandle } from "@/components/note-editor";
import { Button } from "@/components/ui";
import { api } from "@/lib/api";
import type { DeltaOp } from "@/lib/note-delta";
import type { Note, Project } from "@/lib/types";

const BLANK: Note = {
  id: "",
  title: "無題のノート",
  projectId: "",
  tags: [],
  status: "draft",
  updatedLabel: "まだ保存していません",
  body: [],
  suggestions: [],
  sources: [],
  links: [],
  flags: [],
};

/** `id` is undefined for the `/notes/new` draft — nothing is written to the
 *  DB until the first real edit. */
export function NoteClient({ id }: { id?: string }) {
  const router = useRouter();
  const [noteId, setNoteId] = useState<string | undefined>(id);
  const [note, setNote] = useState<Note | null>(id ? null : BLANK);
  const [titleDraft, setTitleDraft] = useState(BLANK.title);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [keyboardBottom, setKeyboardBottom] = useState(0);
  const isDraft = !noteId;

  useBreadcrumb(
    notFound ? null : [{ label: isDraft ? "新しいノート" : note?.title || "無題のノート" }]
  );

  const editorRef = useRef<NoteEditorHandle>(null);

  useEffect(() => {
    api
      .projects()
      .then(setProjects)
      .catch(() => {});
  }, []);

  // Track visualViewport so the mobile bottom bar stays docked above the virtual keyboard.
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!vv) return;
    const update = () => {
      const offset = Math.max(0, Math.round(window.innerHeight - (vv.offsetTop + vv.height)));
      setKeyboardBottom(offset);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  // The authoritative note / id, updated synchronously so rapid edits chain
  // correctly instead of building off a stale render.
  const noteRef = useRef<Note | null>(note);
  const idRef = useRef<string | undefined>(noteId);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const adopt = (n: Note) => {
    noteRef.current = n;
    setNote(n);
    setTitleDraft(n.title);
  };

  const load = useCallback(() => {
    if (!noteId) return;
    api
      .note(noteId)
      .then(adopt)
      .catch(() => setNotFound(true));
  }, [noteId]);
  useEffect(() => {
    load();
  }, [load]);

  /** Append a write to the queue — never runs two at once, and a failure
   * doesn't stall the queue. */
  function enqueue(job: () => Promise<void>) {
    chain.current = chain.current
      .then(async () => {
        setSaving(true);
        try {
          await job();
        } finally {
          setSaving(false);
        }
      })
      .catch((e) => {
        console.error("note write failed", e);
        setSaving(false);
      });
  }

  /**
   * Apply an edit. Local state changes immediately; the write is queued so
   * overlapping edits never race (each write replaces the whole note). On a
   * `/notes/new` draft the first edit creates the row — after that it's a PATCH
   * and the URL is swapped in place (no navigation, no lost focus).
   */
  function mutate(patch: Partial<Note>) {
    const base = noteRef.current;
    if (!base) return;
    adopt({ ...base, ...patch });
    enqueue(async () => {
      const cur = noteRef.current;
      if (!cur) return;
      const payload = {
        title: cur.title,
        body: cur.body,
        suggestions: cur.suggestions,
        tags: cur.tags,
        status: cur.status,
        sources: cur.sources,
        projectId: cur.projectId,
      };
      if (idRef.current) {
        const saved = await api.updateNote(idRef.current, payload);
        noteRef.current = { ...noteRef.current!, updatedLabel: saved.updatedLabel };
        setNote(noteRef.current);
      } else {
        const created = await api.addNote(payload);
        idRef.current = created.id;
        setNoteId(created.id);
        window.history.replaceState(null, "", `/notes/${created.id}`);
        noteRef.current = {
          ...noteRef.current!,
          id: created.id,
          updatedLabel: created.updatedLabel,
        };
        setNote(noteRef.current);
      }
    });
  }

  const saveBody = (ops: DeltaOp[]) => mutate({ body: ops });

  function commitTitle() {
    const base = noteRef.current;
    if (!base) return;
    const next = titleDraft.trim() || "無題のノート";
    setTitleDraft(next);
    if (next !== base.title) {
      mutate({ title: next });
    }
  }

  function act(suggestionId: string, action: "accept" | "dismiss") {
    if (!idRef.current) return;
    enqueue(async () => {
      adopt(await api.suggestion(idRef.current as string, suggestionId, action));
    });
  }

  /** Record an `@`-cited URL as a source of this note. */
  function cite(t: CiteTarget) {
    const base = noteRef.current;
    if (!base) return;
    const label = `${t.title} — ${t.site}`;
    if (base.sources.some((s) => s.url === t.url || s.label === label)) return;
    const n = base.sources.reduce((m, s) => Math.max(m, s.n), 0) + 1;
    mutate({ sources: [...base.sources, { n, label, cited: true, url: t.url }] });
  }

  function addTag() {
    const b = noteRef.current;
    if (!b) return;
    const label = window.prompt("タグ")?.trim();
    if (!label || b.tags.some((t) => t.label === label)) return;
    mutate({ tags: [...b.tags, { label, tone: "neutral" }] });
  }

  function removeTag(label: string) {
    const b = noteRef.current;
    if (!b) return;
    mutate({ tags: b.tags.filter((t) => t.label !== label) });
  }

  function toggleStatus() {
    const b = noteRef.current;
    if (!b) return;
    mutate({ status: b.status === "done" ? "draft" : "done" });
  }

  async function removeNote() {
    setMenuOpen(false);
    if (isDraft) return router.push("/notes");
    if (!window.confirm("このノートを削除しますか？")) return;
    await api.deleteNote(idRef.current as string);
    router.push("/notes");
  }

  if (notFound) return <div className="p-8 text-text/50">ノートが見つかりません。</div>;
  if (!note) return <Loading label="ノートを開いています" />;

  const infoBadgeCount = note.suggestions.length + note.sources.length;

  const sidebarContent = (
    <>
      {note.suggestions.length > 0 && (
        <CollapsiblePanel title={`AIの提案 (${note.suggestions.length})`} defaultOpen>
          {note.suggestions.map((s) => (
            <div
              key={s.id}
              className="flex flex-col gap-[9px] rounded-lg bg-accent/[0.07] px-3 py-[12px] shadow-[0_0_0_1px_var(--color-accent-800)]"
            >
              <div className="flex items-center gap-[6px] text-[10px] uppercase tracking-[0.08em] text-accent">
                <Icon name="sparkle" size={12} />
                {s.kind}
              </div>
              <p className="m-0 text-[13px] leading-[1.75] opacity-80">
                {s.text}
                {s.ref && <sup className="ml-[2px] text-[10px]">{s.ref}</sup>}
              </p>
              <div className="flex items-center gap-[6px]">
                <Button
                  variant="primary"
                  className="text-[12px]"
                  onClick={() => {
                    editorRef.current?.insertTextAtCursor(s.text);
                    act(s.id, "accept");
                    setDrawerOpen(false);
                  }}
                >
                  <Icon name="arrow-down-left" /> 本文に採る
                </Button>
                <button
                  type="button"
                  className="btn btn-ghost ml-auto text-[12px] text-text/45"
                  onClick={() => act(s.id, "dismiss")}
                >
                  消す
                </button>
              </div>
            </div>
          ))}
        </CollapsiblePanel>
      )}

      <CollapsiblePanel title="このノートの状態" defaultOpen={false}>
        {note.flags.length === 0 && (
          <div className="text-[12px] text-text/40">特にありません</div>
        )}
        {note.flags.map((f) => (
          <div key={f.text} className="flex items-center gap-2 text-[12.5px] opacity-90">
            <Icon
              name={f.icon}
              size={15}
              className={
                f.tone === "accent"
                  ? "text-accent"
                  : f.tone === "accent-400"
                    ? "text-accent-400"
                    : "text-neutral-600"
              }
            />
            {f.text}
          </div>
        ))}
      </CollapsiblePanel>

      <CollapsiblePanel
        title={`このノートの出典 (${note.sources.length})`}
        defaultOpen={note.sources.length > 0}
      >
        {note.sources.length === 0 && (
          <div className="text-[12px] text-text/40">まだありません</div>
        )}
        {note.sources.map((s) => {
          const body = (
            <>
              <span className={s.cited ? "text-accent" : ""}>{s.n}</span>
              <span className="min-w-0 flex-1">{s.label}</span>
            </>
          );
          const cls = `flex gap-[7px] text-[12px] leading-[1.45] ${
            s.cited ? "opacity-75" : "opacity-50"
          }`;
          return s.url ? (
            <a
              key={s.n}
              href={s.url}
              target="_blank"
              rel="noreferrer"
              className={`${cls} no-underline hover:opacity-100 hover:underline`}
            >
              {body}
            </a>
          ) : (
            <div key={s.n} className={cls}>
              {body}
            </div>
          );
        })}
      </CollapsiblePanel>

      {note.links.length > 0 && (
        <CollapsiblePanel title="つながるノート" defaultOpen>
          {note.links.map((l) => (
            <Link
              key={l.noteId}
              href={`/notes/${l.noteId}`}
              className="flex flex-col gap-[3px] rounded-lg bg-surface p-[10px] no-underline shadow-[0_0_0_1px_var(--color-neutral-900)]"
            >
              <span className="text-[12.5px] font-medium text-text">{l.title}</span>
              <span className="text-[11px] opacity-60">{l.reason}</span>
            </Link>
          ))}
        </CollapsiblePanel>
      )}

      <div className="mt-auto flex flex-col gap-2 rounded-[9px] bg-accent/[0.07] p-3 shadow-[0_0_0_1px_var(--color-accent-800)]">
        <div className="text-[12px] leading-[1.6]">
          {isDraft ? "書き始めると保存されます" : `${note.sources.length}出典`}
        </div>
        {!isDraft && (
          <Link
            href={`/export?noteId=${note.id}`}
            className="btn btn-primary self-start px-[9px] py-[5px] text-[12px]"
          >
            <Icon name="article" /> 下書きを起こす
          </Link>
        )}
      </div>
    </>
  );

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[1fr_270px]">
      <main className="flex flex-col gap-3 px-4 pt-3 pb-24 md:px-10 md:pt-5 md:pb-10">
        {/* Compact top header bar */}
        <header className="relative flex items-center justify-between gap-2 border-b border-neutral-800/70 pb-2.5">
          <Link
            href="/notes"
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] text-text/70 no-underline hover:bg-white/[0.05] hover:text-text"
          >
            <Icon name="arrow-left" size={14} />
            <span>ノート</span>
          </Link>

          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-[11px] text-text/45">
              {saving && <Spinner className="size-[11px] text-accent" />}
              {saving ? "保存中…" : note.updatedLabel}
            </span>

            <div className="relative">
              <button
                type="button"
                aria-label="ノートの操作メニュー"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
                className="btn btn-ghost flex size-8 items-center justify-center rounded-md p-0 text-text/75"
              >
                <Icon name="dots-three" size={18} />
              </button>

              {menuOpen && (
                <>
                  <button
                    type="button"
                    aria-label="メニューを閉じる"
                    onClick={() => setMenuOpen(false)}
                    className="fixed inset-0 z-30 bg-black/40 md:bg-transparent"
                  />
                  <div className="fixed inset-x-0 bottom-0 z-40 flex flex-col gap-1 rounded-t-2xl border-t border-neutral-800 bg-neutral-900 p-3 pb-6 shadow-2xl md:absolute md:inset-x-auto md:top-full md:right-0 md:bottom-auto md:mt-1.5 md:w-52 md:rounded-xl md:border md:p-1.5">
                    <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-neutral-700 md:hidden" />
                    <button
                      type="button"
                      onClick={() => {
                        toggleStatus();
                        setMenuOpen(false);
                      }}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] text-text hover:bg-white/[0.06] md:py-2"
                    >
                      <Icon
                        name={note.status === "done" ? "circle-dashed" : "check-circle"}
                        size={15}
                        className="text-accent"
                      />
                      <span>{note.status === "done" ? "下書きに戻す" : "完了にする"}</span>
                    </button>
                    {!isDraft && (
                      <Link
                        href={`/export?noteId=${note.id}`}
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] text-text no-underline hover:bg-white/[0.06] md:py-2"
                      >
                        <Icon name="export" size={15} />
                        <span>書き出す</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={removeNote}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] text-red-400 hover:bg-red-500/10 md:py-2"
                    >
                      <Icon name="trash" size={15} />
                      <span>{isDraft ? "破棄" : "削除"}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Inline-editable title */}
        <div className="flex items-center gap-2.5 pt-1">
          <input
            type="text"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.currentTarget.blur();
              }
            }}
            aria-label="ノートのタイトル"
            placeholder="無題のノート"
            className="w-full min-w-0 bg-transparent text-[22px] font-semibold tracking-[-0.025em] text-text outline-none placeholder:text-text/30 sm:text-[26px]"
          />
          <button
            type="button"
            onClick={toggleStatus}
            className={`tag shrink-0 ${note.status === "done" ? "tag-accent" : "tag-outline"}`}
            title="下書き / 完了 を切り替え"
          >
            <Icon name={note.status === "done" ? "check-circle" : "circle-dashed"} size={12} />
            {note.status === "done" ? "完了" : "下書き"}
          </button>
        </div>

        {/* Compact inline metadata chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {note.tags.map((t) => (
            <button
              type="button"
              key={t.label}
              onClick={() => removeTag(t.label)}
              className={`tag ${t.tone === "accent" ? "tag-accent" : t.tone === "outline" ? "tag-outline" : "tag-neutral"} hover:line-through`}
              title="タグを外す"
            >
              {t.label}
              <Icon name="x" size={10} className="ml-[4px] opacity-60" />
            </button>
          ))}
          <button type="button" onClick={addTag} className="tag tag-outline text-text/60">
            <Icon name="plus" size={10} className="mr-[3px]" /> タグ
          </button>
          <label className="ml-auto flex items-center gap-1.5 text-[12px] text-text/55">
            <Icon name="folder-open" size={13} className="text-accent" />
            <select
              className="input w-auto py-[2px] text-[12px]"
              value={note.projectId || ""}
              onChange={(e) => mutate({ projectId: e.target.value })}
            >
              <option value="">プロジェクトなし</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Editor canvas */}
        <div className="max-w-[66ch] flex-1 pt-1">
          <NoteEditor
            key={id ?? "draft"}
            ref={editorRef}
            value={note.body}
            onChange={saveBody}
            onCite={cite}
            placeholder="ここに書く…  選択でツールバー、@ でURLを引用"
          />
        </div>
      </main>

      {/* Desktop sidebar */}
      <aside className="hidden flex-col gap-[16px] border-l border-neutral-800/70 bg-neutral-900 p-[18px_16px] lg:flex">
        {sidebarContent}
      </aside>

      {/* Mobile bottom floating formatting + info bar (tracks visualViewport) */}
      <div
        className="fixed inset-x-0 z-20 flex items-center gap-1 border-t border-neutral-800 bg-neutral-950/95 px-2 py-1.5 backdrop-blur-md md:hidden"
        style={{ bottom: `${keyboardBottom}px` }}
      >
        <div className="flex flex-1 items-center gap-1 overflow-x-auto no-scrollbar">
          <ToolbarBtn label="H2" onClick={() => editorRef.current?.toggleHeader(2)}>
            H2
          </ToolbarBtn>
          <ToolbarBtn label="H3" onClick={() => editorRef.current?.toggleHeader(3)}>
            H3
          </ToolbarBtn>
          <ToolbarBtn label="太字" onClick={() => editorRef.current?.toggleFormat("bold")}>
            <span className="font-bold">B</span>
          </ToolbarBtn>
          <ToolbarBtn label="斜体" onClick={() => editorRef.current?.toggleFormat("italic")}>
            <span className="italic">I</span>
          </ToolbarBtn>
          <ToolbarBtn label="引用" onClick={() => editorRef.current?.toggleFormat("blockquote")}>
            <Icon name="quotes" size={15} />
          </ToolbarBtn>
          <ToolbarBtn label="箇条書き" onClick={() => editorRef.current?.toggleList("bullet")}>
            <Icon name="list-bullets" size={15} />
          </ToolbarBtn>
          <ToolbarBtn label="番号リスト" onClick={() => editorRef.current?.toggleList("ordered")}>
            <Icon name="list-numbers" size={15} />
          </ToolbarBtn>
          <ToolbarBtn label="リンク" onClick={() => editorRef.current?.insertLink()}>
            <Icon name="link" size={15} />
          </ToolbarBtn>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex shrink-0 items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-[12px] font-medium text-text"
        >
          <Icon name="sparkle" size={14} className="text-accent" />
          <span>情報</span>
          {infoBadgeCount > 0 && (
            <span className="rounded-full bg-accent/20 px-1.5 text-[10px] text-accent">
              {infoBadgeCount}
            </span>
          )}
        </button>
      </div>

      {/* Mobile metadata / AI drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 flex flex-col justify-end lg:hidden">
          <button
            type="button"
            aria-label="閉じる"
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/50"
          />
          <div className="relative z-10 flex max-h-[80dvh] flex-col gap-4 overflow-y-auto rounded-t-2xl border-t border-neutral-800 bg-neutral-900 p-4 pb-8">
            <div className="mx-auto h-1 w-10 rounded-full bg-neutral-700" />
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text/70">ノート情報 & AI 提案</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="btn btn-ghost size-7 p-0 text-text/60"
              >
                <Icon name="x" size={14} />
              </button>
            </div>
            {sidebarContent}
          </div>
        </div>
      )}
    </div>
  );
}

function ToolbarBtn({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-md px-2 text-[12px] text-text/80 hover:bg-white/[0.08] active:bg-white/[0.12]"
    >
      {children}
    </button>
  );
}

function CollapsiblePanel({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center justify-between text-left text-[10px] uppercase tracking-[0.09em] text-text/45 hover:text-text/75"
      >
        <span>{title}</span>
        <Icon name={open ? "caret-up" : "caret-down"} size={12} />
      </button>
      {open && children}
    </div>
  );
}
