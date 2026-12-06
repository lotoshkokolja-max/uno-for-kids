import { createFileRoute } from "@tanstack/react-router";
import { StartScreen } from "@/components/uno/start-screen";

export const Route = createFileRoute("/")({
  component: StartScreen,
});
