"use client";

import { authClient, signOut, useSession } from "@repo/api-client/react";
import { Check, CircleUser, Globe, LogOut, Pencil, Plug, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { useProfile } from "@/components/profile/profile-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export function CustomAccountDialog() {
  const t = useTranslations("profiles");
  const tNav = useTranslations("nav");
  const tCommon = useTranslations("common");
  const { data: session } = useSession();
  const user = session?.user;
  const {
    profiles,
    activeProfile,
    switchProfile,
    createProfile,
    renameProfile,
    deleteProfile,
    accountDialogOpen,
    setAccountDialogOpen,
  } = useProfile();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [savingName, setSavingName] = useState(false);

  const [newProfileName, setNewProfileName] = useState("");
  const [creatingProfile, setCreatingProfile] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  useEffect(() => {
    if (user && accountDialogOpen) {
      const parts = (user.name ?? "").trim().split(/\s+/);
      setFirstName(parts[0] ?? "");
      setLastName(parts.slice(1).join(" "));
    }
  }, [user, accountDialogOpen]);

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSavingName(true);
    try {
      const fullName = [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");
      await authClient.updateUser({ name: fullName || user.email });
      toast.success(t("nameSaved"));
    } catch {
      toast.error(t("nameSaveFailed"));
    } finally {
      setSavingName(false);
    }
  }

  async function handleCreateProfile(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newProfileName.trim();
    if (!trimmed) return;
    setCreatingProfile(true);
    try {
      const created = await createProfile(trimmed);
      setNewProfileName("");
      toast.success(t("created", { name: created.name }));
    } catch {
      toast.error(t("createFailed"));
    } finally {
      setCreatingProfile(false);
    }
  }

  async function handleRenameSubmit(id: string) {
    const trimmed = editingName.trim();
    if (!trimmed) return;
    try {
      const updated = await renameProfile(id, trimmed);
      setEditingId(null);
      toast.success(t("renamed", { name: updated.name }));
    } catch {
      toast.error(t("renameFailed"));
    }
  }

  async function handleDelete(id: string, name: string) {
    try {
      await deleteProfile(id);
      toast.success(t("deleted", { name }));
    } catch {
      toast.error(t("deleteFailed"));
    }
  }

  const email = user?.email ?? "";

  return (
    <Dialog open={accountDialogOpen} onOpenChange={setAccountDialogOpen}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("accountTitle")}</DialogTitle>
          <DialogDescription>{t("accountDescription")}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-5 py-1">
          {/* Account info */}
          <div className="flex items-center gap-3.5">
            {user?.image ? (
              <img src={user.image} alt="" className="size-12 rounded-full object-cover" />
            ) : (
              <div className="flex size-12 items-center justify-center rounded-full bg-muted">
                <CircleUser className="size-6 text-muted-foreground" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user?.name || email}</p>
              {email && <p className="truncate text-xs text-muted-foreground">{email}</p>}
            </div>
          </div>

          <form onSubmit={handleSaveName} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="hz-first-name">{t("firstName")}</Label>
              <Input
                id="hz-first-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                disabled={savingName}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="hz-last-name">{t("lastName")}</Label>
              <Input
                id="hz-last-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                disabled={savingName}
              />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" size="sm" disabled={savingName}>
                {t("saveName")}
              </Button>
            </div>
          </form>

          <Separator />

          {/* Profiles section */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">{t("label")}</h3>
              {profiles.length <= 1 && (
                <span className="text-xs text-muted-foreground">{t("lastProfileHint")}</span>
              )}
            </div>

            <ul className="flex flex-col gap-1.5">
              {profiles.map((profile) => {
                const isActive = profile.id === activeProfile?.id;
                const isEditing = editingId === profile.id;
                return (
                  <li
                    key={profile.id}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-3 py-2 text-sm",
                      isActive ? "border-primary/50 bg-primary/5" : "border-border/70"
                    )}
                  >
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenameSubmit(profile.id);
                        }}
                        className="flex flex-1 items-center gap-1.5"
                      >
                        <Input
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          className="h-8 text-sm"
                          autoFocus
                        />
                        <Button type="submit" size="icon-xs" variant="ghost" aria-label={t("saveName")}>
                          <Check className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          onClick={() => setEditingId(null)}
                          aria-label={tCommon("cancel")}
                        >
                          <X className="size-3.5" />
                        </Button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            switchProfile(profile.id);
                            toast.success(t("switched", { name: profile.name }));
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span
                            className={cn(
                              "size-2 shrink-0 rounded-full",
                              isActive ? "bg-primary" : "bg-muted-foreground/30"
                            )}
                          />
                          <span className="truncate font-medium">{profile.name}</span>
                          {isActive && (
                            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[11px] font-medium text-primary">
                              {t("active")}
                            </span>
                          )}
                        </button>
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          aria-label={t("rename")}
                          onClick={() => {
                            setEditingId(profile.id);
                            setEditingName(profile.name);
                          }}
                        >
                          <Pencil className="size-3.5 text-muted-foreground" />
                        </Button>
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          aria-label={t("delete")}
                          disabled={profiles.length <= 1}
                          onClick={() => void handleDelete(profile.id, profile.name)}
                        >
                          <Trash2 className="size-3.5 text-muted-foreground" />
                        </Button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>

            <form onSubmit={handleCreateProfile} className="flex items-center gap-2">
              <Input
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder={t("newPlaceholder")}
                disabled={creatingProfile}
                className="h-9"
              />
              <Button type="submit" size="sm" variant="secondary" disabled={creatingProfile || !newProfileName.trim()}>
                <Plus className="mr-1 size-4" />
                {t("create")}
              </Button>
            </form>
          </div>

          <Separator />

          {/* Quick links & Sign out */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm" onClick={() => setAccountDialogOpen(false)}>
                <Link href="/settings/language">
                  <Globe className="mr-1.5 size-4" />
                  {tNav("settings")}
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" onClick={() => setAccountDialogOpen(false)}>
                <Link href="/settings/connections">
                  <Plug className="mr-1.5 size-4" />
                  {tNav("connections")}
                </Link>
              </Button>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={async () => {
                await signOut();
                window.location.assign("/sign-in");
              }}
            >
              <LogOut className="mr-1.5 size-4" />
              {tCommon("signOut")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
