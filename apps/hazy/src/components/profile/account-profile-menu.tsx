"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import { Check, ChevronsUpDown, CircleUser, LogOut, Plus, Settings2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { useProfile } from "@/components/profile/profile-provider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";

export function AccountProfileMenu() {
  const t = useTranslations("profiles");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const { user } = useUser();
  const { signOut } = useClerk();
  const { profiles, activeProfile, switchProfile, createProfile, setAccountDialogOpen } =
    useProfile();

  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      const created = await createProfile(trimmed);
      setNewName("");
      setCreating(false);
      setOpen(false);
      toast.success(t("created", { name: created.name }));
    } catch {
      toast.error(t("createFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setCreating(false);
          setNewName("");
        }
      }}
    >
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="hz-interactive flex items-center gap-2 rounded-full border border-border/70 bg-background/60 py-1 pr-2.5 pl-1.5 text-xs font-medium text-foreground hover:bg-accent/60"
          aria-label={t("label")}
        >
          {user?.imageUrl ? (
            // biome-ignore lint/performance/noImgElement: Clerk-hosted avatar, tiny
            <img src={user.imageUrl} alt="" className="size-5 rounded-full object-cover" />
          ) : (
            <CircleUser className="size-5 text-muted-foreground" />
          )}
          <span className="max-w-28 truncate">{activeProfile?.name ?? "private"}</span>
          <ChevronsUpDown className="size-3.5 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5 py-2">
          <span className="truncate text-xs font-medium text-foreground">
            {user?.fullName ?? user?.primaryEmailAddress?.emailAddress ?? "Account"}
          </span>
          {user?.primaryEmailAddress?.emailAddress && (
            <span className="truncate text-[11px] font-normal text-muted-foreground">
              {user.primaryEmailAddress.emailAddress}
            </span>
          )}
        </DropdownMenuLabel>

        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
          {t("label")}
        </DropdownMenuLabel>

        {profiles.map((profile) => {
          const active = profile.id === activeProfile?.id;
          return (
            <DropdownMenuItem
              key={profile.id}
              onSelect={() => {
                switchProfile(profile.id);
                toast.success(t("switched", { name: profile.name }));
              }}
              className="flex items-center justify-between gap-2"
            >
              <span className="truncate">{profile.name}</span>
              {active && <Check className="size-4 shrink-0 text-primary" />}
            </DropdownMenuItem>
          );
        })}

        {creating ? (
          <form onSubmit={handleCreate} className="flex items-center gap-1.5 px-2 py-1.5">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t("newPlaceholder")}
              className="h-8 text-xs"
              disabled={submitting}
              autoFocus
              onKeyDown={(e) => e.stopPropagation()}
            />
            <Button type="submit" size="xs" disabled={submitting || !newName.trim()}>
              <Plus className="size-3.5" />
            </Button>
          </form>
        ) : (
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              setCreating(true);
            }}
            className="text-muted-foreground"
          >
            <Plus className="mr-2 size-4" />
            {t("create")}
          </DropdownMenuItem>
        )}

        <DropdownMenuSeparator />

        <DropdownMenuItem
          onSelect={() => {
            setOpen(false);
            setAccountDialogOpen(true);
          }}
        >
          <Settings2 className="mr-2 size-4" />
          {t("manageAccount")}
        </DropdownMenuItem>

        <DropdownMenuItem
          onSelect={() => signOut({ redirectUrl: `/${locale}/sign-in` })}
          className="text-destructive focus:text-destructive"
        >
          <LogOut className="mr-2 size-4" />
          {tCommon("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
