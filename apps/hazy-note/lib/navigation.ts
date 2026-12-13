import {
  Link as RouterLink,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { type ComponentProps, createElement } from "react";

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

  return {
    push(href: string) {
      return navigate({ to: href as never });
    },
    replace(href: string) {
      return navigate({ to: href as never, replace: true });
    },
  };
}

export function useSearchParams(): URLSearchParams {
  const searchStr = useLocation({
    select: (location) => location.searchStr ?? "",
  });
  return new URLSearchParams(searchStr);
}
