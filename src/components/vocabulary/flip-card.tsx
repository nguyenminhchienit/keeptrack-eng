"use client";

import { motion } from "framer-motion";
import { Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CardFace {
  word: string;
  pronunciation?: string | null;
  partOfSpeech?: string | null;
  vietnameseMeaning?: string | null;
  definition?: string | null;
  example?: string | null;
}

export function speak(text: string) {
  try {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch {}
}

/** 3D flip card: English on the front, meanings and example on the back. */
export function FlipCard({ card, flipped, onFlip, className }: { card: CardFace; flipped: boolean; onFlip: () => void; className?: string }) {
  const face = "absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl border bg-card p-6 text-center shadow-sm [backface-visibility:hidden]";
  return (
    <div className={cn("relative h-72 w-full [perspective:1200px] sm:h-80", className)}>
      <motion.div
        role="button"
        tabIndex={0}
        aria-label={flipped ? "Show front" : "Show answer"}
        onClick={onFlip}
        onKeyDown={(e) => {
          if (e.key === "Enter") onFlip();
        }}
        className="relative h-full w-full cursor-pointer [transform-style:preserve-3d]"
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className={face}>
          {card.partOfSpeech && <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">{card.partOfSpeech}</span>}
          <p className="text-3xl font-semibold tracking-tight sm:text-4xl">{card.word}</p>
          {card.pronunciation && <p className="font-mono text-sm text-muted-foreground">{card.pronunciation}</p>}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              speak(card.word);
            }}
            className="mt-1 flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Pronounce"
          >
            <Volume2 className="size-4" />
          </button>
          <p className="absolute bottom-4 text-[11px] text-muted-foreground">Tap or press Space to flip</p>
        </div>
        <div className={cn(face, "[transform:rotateY(180deg)] bg-gradient-to-br from-card to-accent/60")}>
          <p className="text-lg font-semibold text-primary">{card.vietnameseMeaning || "—"}</p>
          {card.definition && <p className="max-w-md text-sm">{card.definition}</p>}
          {card.example && <p className="max-w-md text-sm italic text-muted-foreground">“{card.example}”</p>}
          <p className="text-xs text-muted-foreground">
            {card.word}
            {card.pronunciation ? ` · ${card.pronunciation}` : ""}
          </p>
        </div>
      </motion.div>
    </div>
  );
}
