import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Start loading route code and data on hover/focus instead of waiting for a click.
    defaultPreload: "intent",
    // Keep prefetched routes warm long enough for normal menu navigation.
    defaultPreloadStaleTime: 30_000,
  });

  return router;
};
