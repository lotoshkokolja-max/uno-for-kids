import type { Card, Color } from "@/lib/uno/engine";
import { useI18n } from "@/lib/i18n";

const COLOR_CLASS: Record<Color, string> = {
  red: "bg-uno-red",
  blue: "bg-uno-blue",
  green: "bg-uno-green",
  yellow: "bg-uno-yellow",
};

export function cardLabel(card: Card, names: { skip: string; reverse: string; draw2: string; wild: string; wild4: string }, colors: Record<Color, string>): string {
  if (card.kind === "number") return `${colors[card.color]} ${card.value}`;
  if (card.kind === "skip" || card.kind === "reverse" || card.kind === "draw2") {
    return `${colors[card.color]} ${names[card.kind]}`;
  }
  return names[card.kind];
}

function Glyph({ card, paint }: { card: Card; paint?: Color | "segments" | null }) {
  if (card.kind === "number") return <span className="text-3xl leading-none font-extrabold">{card.value}</span>;
  if (card.kind === "skip") {
    return (
      <svg viewBox="0 0 48 48" className="size-9" aria-hidden="true">
        <circle cx="24" cy="24" r="14" fill="none" stroke="currentColor" strokeWidth="4" />
        <path d="M16 16 L32 32" stroke="currentColor" strokeWidth="4" />
      </svg>
    );
  }
  if (card.kind === "reverse") {
    return (
      <svg viewBox="0 0 48 48" className="size-9" aria-hidden="true">
        <path d="M14 18h16M30 12l8 6-8 6M34 30H18M18 24l-8 6 8 6" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (card.kind === "draw2") return <span className="text-2xl leading-none font-extrabold">+2</span>;
  if (paint && paint !== "segments") {
    return <span className="text-xl leading-none font-extrabold">{card.kind === "wild4" ? "+4" : "W"}</span>;
  }
  return <span className="text-xl leading-none font-extrabold text-fg">{card.kind === "wild4" ? "+4" : "W"}</span>;
}

export function CardFace({
  card,
  paint,
  small = false,
}: {
  card: Card;
  paint?: Color | "segments" | null;
  small?: boolean;
}) {
  const wild = card.kind === "wild" || card.kind === "wild4";
  const paintColor = paint && paint !== "segments" ? paint : null;
  const solid: Color | null = !wild && "color" in card ? card.color : paintColor;
  const showSegments = wild && !paintColor;
  return (
    <div
      className={`uno-card relative overflow-hidden ${small ? "uno-card-sm" : ""} ${solid ? COLOR_CLASS[solid] : "bg-uno-ink"}`}
    >
      {showSegments ? (
        <div className="absolute inset-0 grid grid-cols-2 grid-rows-2">
          <div className="bg-uno-red" />
          <div className="bg-uno-blue" />
          <div className="bg-uno-yellow" />
          <div className="bg-uno-green" />
        </div>
      ) : null}
      <div className={`absolute inset-2 flex items-center justify-center rounded-full ${showSegments ? "bg-uno-ink text-fg" : "bg-fg/95 text-uno-ink"}`}>
        <span className={solid ? COLOR_CLASS[solid].replace("bg-", "text-") : ""}>
          <Glyph card={card} paint={showSegments ? "segments" : solid} />
        </span>
      </div>
      <span className="absolute top-1 left-1.5 text-xs font-extrabold text-fg">
        {card.kind === "number" ? card.value : card.kind === "draw2" ? "+2" : card.kind === "wild4" ? "+4" : card.kind === "wild" ? "" : ""}
      </span>
    </div>
  );
}

export function CardButton({
  card,
  playable,
  onPlay,
}: {
  card: Card;
  playable: boolean;
  onPlay: (id: string) => void;
}) {
  const { t } = useI18n();
  const label = cardLabel(card, t.cardsNames, t.colors);
  return (
    <button
      type="button"
      disabled={!playable}
      aria-label={`${t.aria.playCard}: ${label}`}
      onClick={() => playable && onPlay(card.id)}
      className={`shrink-0 rounded-xl transition ${playable ? "uno-playable -translate-y-2" : "cursor-default opacity-55"}`}
    >
      <CardFace card={card} />
    </button>
  );
}
