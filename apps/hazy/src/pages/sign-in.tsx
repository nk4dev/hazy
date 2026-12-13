import { signInWithGitHub, useSession } from "@repo/api-client/react";
import { Navigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { HazyMark } from "@/components/hazy-mark";
import { Button } from "@/components/ui/button";

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 fill-current">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

export function SignInPage() {
  const { data: session, isPending } = useSession();
  const search = useSearch({ strict: false }) as { redirect_url?: string };
  const [loading, setLoading] = useState(false);

  const rawRedirect = search.redirect_url;
  const targetPath = rawRedirect?.startsWith("/") ? rawRedirect : "/library";

  if (!isPending && session?.user) {
    return <Navigate to={targetPath as never} replace />;
  }

  async function handleGitHubSignIn() {
    setLoading(true);
    try {
      const callbackURL = `${window.location.origin}${targetPath}`;
      await signInWithGitHub(callbackURL);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-12">
      <div className="flex w-full max-w-sm flex-col items-center gap-6 rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
        <div className="flex flex-col items-center gap-3">
          <HazyMark size={36} />
          <div className="space-y-1">
            <h1 className="text-xl font-medium tracking-tight">Hazy</h1>
            <p className="text-sm text-muted-foreground">
              Save links, ask questions about your own reading, and catch up later.
            </p>
          </div>
        </div>

        <Button
          type="button"
          size="lg"
          className="w-full gap-2"
          disabled={loading || isPending}
          onClick={handleGitHubSignIn}
        >
          <GitHubIcon />
          {loading ? "Redirecting to GitHub..." : "Continue with GitHub"}
        </Button>
      </div>
    </div>
  );
}
