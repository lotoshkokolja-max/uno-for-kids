import { createFileRoute } from "@tanstack/react-router";
import { LocalPlay } from "@/components/uno/local-play";

export const Route = createFileRoute("/local")({
  component: LocalPlay,
});
