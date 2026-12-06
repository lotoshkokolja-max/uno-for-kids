import { CardFace } from "@/components/uno/card-view";
import { useI18n } from "@/lib/i18n";
import type { Card } from "@/lib/uno/engine";

const SAMPLES: Record<string, Card[]> = {
  deck: [
    { id: "r1", kind: "number", color: "red", value: 7 },
    { id: "r2", kind: "skip", color: "blue" },
    { id: "r3", kind: "wild" },
    { id: "r4", kind: "wild4" },
  ],
  specials: [
    { id: "s1", kind: "skip", color: "red" },
    { id: "s2", kind: "reverse", color: "green" },
    { id: "s3", kind: "draw2", color: "yellow" },
  ],
  wilds: [
    { id: "w1", kind: "wild" },
    { id: "w2", kind: "wild4" },
  ],
};

export function RulesBlock() {
  const { t } = useI18n();
  return (
    <section className="mx-auto w-full max-w-3xl px-5 py-12 text-fg">
      <h2 className="text-2xl font-extrabold">{t.rulesTitle}</h2>
      <p className="mt-2 max-w-2xl text-muted">{t.rulesLead}</p>
      <div className="mt-8 flex flex-col gap-8">
        {t.rules.map((section) => (
          <article key={section.id} className="rounded-2xl bg-surface px-5 py-5">
            <h3 className="text-lg font-extrabold">{section.title}</h3>
            {SAMPLES[section.id] ? (
              <div className="mt-3 flex gap-2">
                {SAMPLES[section.id]!.map((card) => (
                  <CardFace key={card.id} card={card} small />
                ))}
              </div>
            ) : null}
            <div className="mt-3 flex flex-col gap-2 text-fg/95">
              {section.body.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
