import {
  Link as RouterLink,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { type ComponentProps, createElement } from "react";
import { useSetLocale } from "./provider";
import type { AppLocale } from "./routing";

type RouterLinkProps = ComponentProps<typeof RouterLink>;

export function Link({
  href,
  ...props
}: Omit<RouterLinkProps, "to"> & { href: string }) {
  return createElement(RouterLink, { to: href as never, ...props });
}

export function usePathname(): string {
  return useLocation({ select: (location) => location.pathname });
}

export function useRouter() {
  const navigate = useNavigate();
  const setLocale = useSetLocale();

  return {
    push(href: string) {
      return navigate({ to: href as never });
    },
    replace(href: string, options?: { locale?: AppLocale }) {
      if (options?.locale) {
        setLocale(options.locale);
      }
      return navigate({ to: href as never, replace: true });
    },
  };
}
