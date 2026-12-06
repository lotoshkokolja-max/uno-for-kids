import { createFileRoute } from "@tanstack/react-router";
import { OnlinePlay } from "@/components/uno/online-play";

export const Route = createFileRoute("/play/$code")({
  component: PlayRoute,
});

function PlayRoute() {
  const { code } = Route.useParams();
  return <OnlinePlay key={code} code={code} />;
}
