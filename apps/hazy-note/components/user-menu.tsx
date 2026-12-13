import { signOut, useSession } from "@repo/api-client/react";
import { useState } from "react";

export function UserMenu() {
  const { data: session } = useSession();
  const user = session?.user;
  const [open, setOpen] = useState(false);

  if (!user) return null;

  const initial = (user.name || user.email || "U").slice(0, 1).toUpperCase();

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="アカウントメニュー"
        className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-white/[0.06] text-xs font-medium text-text hover:bg-white/[0.12]"
      >
        {user.image ? (
          <img src={user.image} alt="" className="h-full w-full object-cover" />
        ) : (
          initial
        )}
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="メニューを閉じる"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40"
          />
          <div className="absolute right-0 z-50 mt-2 w-52 rounded-lg border border-white/10 bg-neutral-900 p-2 shadow-xl">
            <div className="border-b border-white/[0.06] px-2 py-1.5">
              <p className="truncate text-xs font-medium text-text">
                {user.name || user.email}
              </p>
              {user.email && (
                <p className="truncate text-[11px] text-text/50">{user.email}</p>
              )}
            </div>
            <button
              type="button"
              onClick={async () => {
                setOpen(false);
                await signOut();
                window.location.assign("/sign-in");
              }}
              className="mt-1 flex w-full items-center rounded-md px-2 py-1.5 text-left text-xs text-red-400 hover:bg-white/[0.06]"
            >
              サインアウト
            </button>
          </div>
        </>
      )}
    </div>
  );
}
