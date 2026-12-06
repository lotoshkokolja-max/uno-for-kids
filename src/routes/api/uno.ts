import { createFileRoute } from "@tanstack/react-router";
import { handleUnoRequest } from "@/lib/uno/rooms.server";

export const Route = createFileRoute("/api/uno")({
  server: {
    handlers: {
      POST: ({ request }) => handleUnoRequest(request),
    },
  },
});
