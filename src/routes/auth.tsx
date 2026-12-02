import { createFileRoute } from "@tanstack/react-router";
import { AuthForm } from "@/components/auth-form";
import { pageHead } from "@/lib/workspace";
export const Route = createFileRoute("/auth")({
  head: () => pageHead("Acesso", "Entre ou crie sua conta privada na AutoDark."),
  component: AuthForm,
});
