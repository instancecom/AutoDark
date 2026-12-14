import { createFileRoute } from "@tanstack/react-router";
import { StudioPage } from "@/components/studio-page";
import { loadWorkspace, pageHead } from "@/lib/workspace";
export const Route = createFileRoute("/_authenticated/studio")({
 validateSearch:(search:Record<string,unknown>)=>({channel:typeof search.channel==="string"?search.channel:undefined}),
 head:()=>pageHead("Estúdio de conteúdo","Biblioteca, planejamento e produtividade do AutoDark."),
 loader:({context,location})=>loadWorkspace(context.queryClient,new URLSearchParams(location.searchStr).get("channel")||undefined),
 staleTime:15_000, component:()=> <StudioPage data={Route.useLoaderData()}/>,
});
