import { createFileRoute } from "@tanstack/react-router";
import { TelegramPage } from "@/components/telegram-page";
export const Route = createFileRoute("/_authenticated/telegram")({ component: TelegramPage });
