"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Layers, RotateCcw, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { Progress } from "@/components/ui/primitives";
import { FlipCard, type CardFace } from "./flip-card";

function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Browse a deck of cards with flip, shuffle and keyboard shortcuts (Space = flip, ←/→ = navigate). */
export function Flashcards({ cards, deckLabel }: { cards: (CardFace & { id: string })[]; deckLabel: string }) {
  const [order, setOrder] = useState<string[]>(() => cards.map((c) => c.id));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const key = cards.map((c) => c.id).join();
  useEffect(() => {
    setOrder(cards.map((c) => c.id));
    setIndex(0);
    setFlipped(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const deck = order.map((id) => byId.get(id)).filter((c): c is CardFace & { id: string } => !!c);
  const current = deck[Math.min(index, deck.length - 1)];

  const go = (delta: number) => {
    setFlipped(false);
    setIndex((i) => (deck.length ? (i + delta + deck.length) % deck.length : 0));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.key === " ") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!deck.length || !current) {
    return <EmptyState icon={Layers} title="No cards in this deck" description="Add words or change the filters to build a flashcard deck." />;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Deck: <span className="font-medium text-foreground">{deckLabel}</span> · {deck.length} cards
        </p>
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setOrder(shuffled(cards.map((c) => c.id)));
              setIndex(0);
              setFlipped(false);
            }}
          >
            <Shuffle /> Shuffle
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setOrder(cards.map((c) => c.id));
              setIndex(0);
              setFlipped(false);
            }}
          >
            <RotateCcw /> Reset
          </Button>
        </div>
      </div>
      <Progress value={((index + 1) / deck.length) * 100} className="h-1.5" />
      <FlipCard key={current.id} card={current} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
      <div className="flex items-center justify-between">
        <Button variant="outline" onClick={() => go(-1)} aria-label="Previous card">
          <ChevronLeft /> Prev
        </Button>
        <span className="text-sm tabular-nums text-muted-foreground">
          {index + 1} / {deck.length}
        </span>
        <Button variant="outline" onClick={() => go(1)} aria-label="Next card">
          Next <ChevronRight />
        </Button>
      </div>
      <p className="hidden text-center text-xs text-muted-foreground sm:block">Shortcuts: Space to flip · ← → to navigate</p>
    </div>
  );
}
