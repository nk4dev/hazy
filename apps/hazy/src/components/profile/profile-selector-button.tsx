"use client";

import { Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useProfile } from "@/components/profile/profile-provider";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type ProfileSelectorButtonProps = {
  selectedProfileIds: string[];
  isPending?: boolean;
  onSave: (nextProfileIds: string[]) => void;
};

export function ProfileSelectorButton({
  selectedProfileIds,
  isPending = false,
  onSave,
}: ProfileSelectorButtonProps) {
  const t = useTranslations("profiles");
  const { profiles } = useProfile();

  if (profiles.length === 0) return null;

  function toggleProfile(profileId: string) {
    if (isPending) return;
    const exists = selectedProfileIds.includes(profileId);
    if (exists && selectedProfileIds.length <= 1) return;
    const nextIds = exists
      ? selectedProfileIds.filter((id) => id !== profileId)
      : [...selectedProfileIds, profileId];
    onSave(nextIds);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={isPending}>
          <Users className="size-3.5" />
          {t("assignProfiles")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" collisionPadding={16} className="w-56">
        <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
          {t("label")}
        </DropdownMenuLabel>
        <div className="flex flex-col gap-0.5 py-1">
          {profiles.map((profile) => {
            const checked = selectedProfileIds.includes(profile.id);
            const disableUncheck = checked && selectedProfileIds.length <= 1;
            return (
              <button
                key={profile.id}
                type="button"
                disabled={isPending || disableUncheck}
                onClick={() => toggleProfile(profile.id)}
                className="flex w-full items-center gap-2.5 rounded-sm px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Checkbox
                  checked={checked}
                  tabIndex={-1}
                  aria-hidden="true"
                  className="pointer-events-none"
                />
                <span className="truncate">{profile.name}</span>
              </button>
            );
          })}
        </div>
        {selectedProfileIds.length <= 1 && (
          <>
            <DropdownMenuSeparator />
            <p className="px-2 py-1 text-[11px] text-muted-foreground">
              {t("atLeastOneProfile")}
            </p>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
