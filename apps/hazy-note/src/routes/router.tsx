import { useSession } from "@repo/api-client/react";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Navigate,
  Outlet,
  useParams,
} from "@tanstack/react-router";
import AnalyzePage from "@/app/(app)/analyze/page";
import { CaptureClient } from "@/app/(app)/capture/capture-client";
import { ExportClient } from "@/app/(app)/export/export-client";
import { ItemDetailClient } from "@/app/(app)/library/[id]/item-detail-client";
import { LibraryClient } from "@/app/(app)/library/library-client";
import { NoteClient } from "@/app/(app)/notes/[id]/note-client";
import { NotesClient } from "@/app/(app)/notes/notes-client";
import { ProjectClient } from "@/app/(app)/projects/[id]/project-client";
import SearchPage from "@/app/(app)/search/page";
import TagsPage from "@/app/(app)/tags/page";
import { AppShell } from "@/components/app-shell";
import { SignInPage } from "@/src/pages/sign-in";

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { data: session, isPending } = useSession();

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
      </div>
    );
  }

  if (!session?.user) {
    const back =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : "/notes";
    return (
      <Navigate
        to="/sign-in"
        search={{ redirect_url: back } as never}
        replace
      />
    );
  }

  return <>{children}</>;
}

function ItemDetailRoute() {
  const { id } = useParams({ from: "/_app/library/$id" });
  return <ItemDetailClient id={id} />;
}

function NoteDetailRoute() {
  const { id } = useParams({ from: "/_app/notes/$id" });
  return <NoteClient id={id} />;
}

function ProjectDetailRoute() {
  const { id } = useParams({ from: "/_app/projects/$id" });
  return <ProjectClient id={id} />;
}

const rootRoute = createRootRoute({
  component: () => <Outlet />,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: () => <Navigate to="/notes" replace />,
});

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-in",
  component: SignInPage,
});

const signUpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-up",
  component: () => <Navigate to="/sign-in" replace />,
});

const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "_app",
  component: () => (
    <RequireAuth>
      <AppShell>
        <Outlet />
      </AppShell>
    </RequireAuth>
  ),
});

const captureRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/capture",
  component: CaptureClient,
});

const libraryRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/library",
  component: LibraryClient,
});

const libraryDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/library/$id",
  component: ItemDetailRoute,
});

const notesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/notes",
  component: NotesClient,
});

const notesNewRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/notes/new",
  component: () => <NoteClient />,
});

const noteDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/notes/$id",
  component: NoteDetailRoute,
});

const projectDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/projects/$id",
  component: ProjectDetailRoute,
});

const tagsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/tags",
  component: TagsPage,
});

const searchRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/search",
  component: SearchPage,
});

const analyzeRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/analyze",
  component: AnalyzePage,
});

const exportRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/export",
  component: ExportClient,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  signInRoute,
  signUpRoute,
  appLayoutRoute.addChildren([
    captureRoute,
    libraryRoute,
    libraryDetailRoute,
    notesRoute,
    notesNewRoute,
    noteDetailRoute,
    projectDetailRoute,
    tagsRoute,
    searchRoute,
    analyzeRoute,
    exportRoute,
  ]),
]);

export const router = createRouter({
  routeTree,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
