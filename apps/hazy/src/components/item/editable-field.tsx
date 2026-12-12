"use client";

import { Loader2, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Click-to-edit text — Enter/blur commits, Escape reverts. Empty commits `null`. */
export function EditableField({
  value,
  placeholder,
  onCommit,
  pending,
  label,
  className,
  inputClassName,
  valueClassName,
  onValueClick,
  wrap = false,
  multiline = false,
}: {
  value: string | null;
  placeholder: string;
  onCommit: (next: string | null) => void;
  pending?: boolean;
  label: string;
  className?: string;
  inputClassName?: string;
  valueClassName?: string;
  /** When set, the display text (not the edit button) is clickable — e.g. filter-by-domain. */
  onValueClick?: () => void;
  /** Let a long value wrap onto several lines (e.g. the item title) instead of truncating. */
  wrap?: boolean;
  /** Use a textarea with explicit Save/Cancel actions instead of a single-line input. */
  multiline?: boolean;
}) {
  const t = useTranslations("item");
  const tCommon = useTranslations("common");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const committedRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editing && multiline) {
      textareaRef.current?.focus();
    }
  }, [editing, multiline]);

  function start() {
    setDraft(value ?? "");
    committedRef.current = false;
    setEditing(true);
  }

  function commit() {
    if (committedRef.current) return;
    committedRef.current = true;
    setEditing(false);
    const next = draft.trim();
    if (next !== (value ?? "")) onCommit(next || null);
  }

  function revert() {
    committedRef.current = true;
    setEditing(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      revert();
    }
  }

  function onTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      commit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      revert();
    }
  }

  if (editing) {
    if (multiline) {
      return (
        <div className={cn("flex w-full flex-col gap-2", className)}>
          <textarea
            ref={textareaRef}
            rows={4}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onTextareaKeyDown}
            placeholder={placeholder}
            aria-label={label}
            className={cn(
              "w-full min-w-0 rounded-md border border-input bg-transparent px-2.5 py-1.5 text-sm shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30",
              inputClassName
            )}
          />
          <div className="flex items-center justify-end gap-1.5">
            <Button type="button" variant="ghost" size="sm" onClick={revert}>
              {tCommon("cancel")}
            </Button>
            <Button type="button" size="sm" onClick={commit}>
              {tCommon("save")}
            </Button>
          </div>
        </div>
      );
    }

    return (
      <Input
        autoFocus
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={commit}
        placeholder={placeholder}
        aria-label={label}
        className={cn("h-auto py-0.5", inputClassName)}
      />
    );
  }

  return (
    <span
      className={cn(
        "min-w-0 items-center gap-1",
        wrap ? "flex max-w-full items-start" : "inline-flex",
        className
      )}
    >
      {onValueClick && value ? (
        <button
          type="button"
          className={cn("min-w-0 truncate hover:underline", valueClassName)}
          onClick={onValueClick}
        >
          {value}
        </button>
      ) : (
        <span
          className={cn(
            "min-w-0",
            wrap ? "[overflow-wrap:anywhere]" : "truncate",
            multiline && "whitespace-pre-wrap",
            valueClassName
          )}
        >
          {value || placeholder}
        </span>
      )}
      {pending ? (
        <Loader2 className="size-3 shrink-0 animate-spin text-muted-foreground" />
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t("editField", { field: label })}
          className="shrink-0 text-muted-foreground hover:text-foreground"
          onClick={start}
        >
          <Pencil className="size-3" />
        </Button>
      )}
    </span>
  );
}
