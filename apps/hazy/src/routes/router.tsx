import { useSession } from "@repo/api-client/react";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Navigate,
  Outlet,
  useParams,
} from "@tanstack/react-router";
import { useTranslations } from "use-intl";
import { AskThreadView } from "@/components/ask/ask-thread-view";
import { AskView } from "@/components/ask/ask-view";
import { CollectionDetailView } from "@/components/collections/collection-detail-view";
import { CollectionsView } from "@/components/collections/collections-view";
import { ConnectApprovalView } from "@/components/connect/connect-approval-view";
import { HazyMark } from "@/components/hazy-mark";
import { ItemDetailView } from "@/components/item/item-detail-view";
import { Header } from "@/components/layout/header";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar";
import { LibraryView } from "@/components/library/library-view";
import { CustomAccountDialog } from "@/components/profile/custom-account-dialog";
import { ProfileProvider } from "@/components/profile/profile-provider";
import { QueryProvider } from "@/components/providers/query-provider";
import { ReadLaterView } from "@/components/read-later/read-later-view";
import { ConnectedAppsView } from "@/components/settings/connected-apps-view";
import { LanguageSettingsView } from "@/components/settings/language-settings-view";
import { SettingsNav } from "@/components/settings/settings-nav";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "@/i18n/provider";
import DocsPage from "@/pages/docs";
import { SignInPage } from "@/pages/sign-in";

function RootLayout() {
  return (
    <I18nProvider>
      <QueryProvider>
        <TooltipProvider>
          <Outlet />
          <Toaster mobileOffset={{ bottom: "calc(76px + env(safe-area-inset-bottom))" }} />
        </TooltipProvider>
      </QueryProvider>
    </I18nProvider>
  );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { data: session, isPending } = useSession();

  if (isPending) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <div className="size-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!session?.user) {
    const back =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : "/library";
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

function AuthenticatedAppLayout() {
  return (
    <RequireAuth>
      <ProfileProvider>
        <div className="flex min-h-dvh flex-col overflow-x-clip">
          <Header />
          <main className="flex flex-1 flex-col pt-[env(safe-area-inset-top)] pb-[calc(4rem+env(safe-area-inset-bottom))] sm:pt-0 sm:pb-0">
            <Outlet />
          </main>
          <MobileTabBar />
          <CustomAccountDialog />
        </div>
      </ProfileProvider>
    </RequireAuth>
  );
}

function SettingsLayout() {
  const t = useTranslations("common");

  return (
    <div className="hz-page max-w-xl">
      <h1 className="mb-5 text-2xl font-medium tracking-tight">{t("settings")}</h1>
      <SettingsNav />
      <Outlet />
    </div>
  );
}

function ConnectLayout() {
  return (
    <RequireAuth>
      <div className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-background px-4 py-12">
        <div className="flex items-center gap-2">
          <HazyMark size={28} />
          <span className="text-lg font-medium">Hazy</span>
        </div>
        <ConnectApprovalView />
      </div>
    </RequireAuth>
  );
}

function ItemRouteView() {
  const { id } = useParams({ from: "/_app/item/$id" });
  return <ItemDetailView id={id} />;
}

function CollectionRouteView() {
  const { id } = useParams({ from: "/_app/collections/$id" });
  return <CollectionDetailView id={id} />;
}

function AskThreadRouteView() {
  const { threadId } = useParams({ from: "/_app/ask/$threadId" });
  return <AskThreadView threadId={threadId} />;
}

const rootRoute = createRootRoute({
  component: RootLayout,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: () => <Navigate to="/library" replace />,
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

const docsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/docs",
  component: DocsPage,
});

const connectorIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/connector",
  component: () => <Navigate to="/settings/connections" replace />,
});

const connectorAddRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/connector/add",
  component: ConnectLayout,
});

const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "_app",
  component: AuthenticatedAppLayout,
});

const libraryRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/library",
  component: LibraryView,
});

const itemDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/item/$id",
  component: ItemRouteView,
});

const collectionsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/collections",
  component: CollectionsView,
});

const collectionDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/collections/$id",
  component: CollectionRouteView,
});

const askRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/ask",
  component: AskView,
});

const askThreadRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/ask/$threadId",
  component: AskThreadRouteView,
});

const readLaterRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/read-later",
  component: ReadLaterView,
});

const settingsLayoutRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/settings",
  component: SettingsLayout,
});

const settingsLanguageRoute = createRoute({
  getParentRoute: () => settingsLayoutRoute,
  path: "/language",
  component: LanguageSettingsView,
});

const settingsConnectionsRoute = createRoute({
  getParentRoute: () => settingsLayoutRoute,
  path: "/connections",
  component: ConnectedAppsView,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  signInRoute,
  signUpRoute,
  docsRoute,
  connectorIndexRoute,
  connectorAddRoute,
  appLayoutRoute.addChildren([
    libraryRoute,
    itemDetailRoute,
    collectionsRoute,
    collectionDetailRoute,
    askRoute,
    askThreadRoute,
    readLaterRoute,
    settingsLayoutRoute.addChildren([
      settingsLanguageRoute,
      settingsConnectionsRoute,
    ]),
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
