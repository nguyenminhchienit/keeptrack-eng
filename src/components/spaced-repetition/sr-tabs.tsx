"use client";

import { useState } from "react";
import { CalendarClock, GraduationCap, History, RotateCcw } from "lucide-react";
import { Badge, EmptyState } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { formatInterval } from "@/features/vocabulary/sm2";
import type { ReviewData, ReviewCard } from "@/features/vocabulary/queries";
import { ReviewSession } from "./review-session";

const RATING_VARIANT = { AGAIN: "destructive", HARD: "warning", GOOD: "default", EASY: "success" } as const;

function dateLabel(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function WordRow({ v, right }: { v: ReviewCard; right: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{v.word}</p>
        <p className="truncate text-xs text-muted-foreground">{v.vietnameseMeaning || v.definition || "—"}</p>
      </div>
      {right}
    </li>
  );
}

export function SpacedRepetitionTabs({ data, initialTab }: { data: ReviewData; initialTab: string }) {
  const [tab, setTab] = useState(["review", "upcoming", "mastered", "history"].includes(initialTab) ? initialTab : "review");
  const due = [...data.overdue, ...data.dueToday];
  return (
    <Tabs value={tab} onValueChange={setTab} id="review">
      <TabsList>
        <TabsTrigger value="review">
          <RotateCcw /> Review ({due.length})
        </TabsTrigger>
        <TabsTrigger value="upcoming">
          <CalendarClock /> Upcoming ({data.upcoming.length})
        </TabsTrigger>
        <TabsTrigger value="mastered">
          <GraduationCap /> Mastered ({data.mastered.length})
        </TabsTrigger>
        <TabsTrigger value="history">
          <History /> History
        </TabsTrigger>
      </TabsList>

      <TabsContent value="review" className="space-y-4">
        <ReviewSession due={due} fresh={data.fresh} completedToday={data.completedToday} />
        {data.overdue.length > 0 && (
          <div className="rounded-xl border bg-card">
            <p className="border-b px-4 py-2.5 text-xs font-medium text-destructive">Overdue ({data.overdue.length})</p>
            <ul className="divide-y">
              {data.overdue.slice(0, 20).map((v) => (
                <WordRow key={v.id} v={v} right={<Badge variant="destructive">since {dateLabel(v.nextReviewAt!)}</Badge>} />
              ))}
            </ul>
          </div>
        )}
      </TabsContent>

      <TabsContent value="upcoming">
        {data.upcoming.length === 0 ? (
          <EmptyState icon={CalendarClock} title="No reviews in the next 7 days" />
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {data.upcoming.map((v) => (
              <WordRow key={v.id} v={v} right={<Badge variant="outline">{dateLabel(v.nextReviewAt!)}</Badge>} />
            ))}
          </ul>
        )}
      </TabsContent>

      <TabsContent value="mastered">
        {data.mastered.length === 0 ? (
          <EmptyState icon={GraduationCap} title="No mastered words yet" description="A word is mastered once its review interval reaches 21 days." />
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {data.mastered.map((v) => (
              <WordRow key={v.id} v={v} right={<Badge variant="success">every {formatInterval(v.intervalDays)}</Badge>} />
            ))}
          </ul>
        )}
      </TabsContent>

      <TabsContent value="history">
        {data.history.length === 0 ? (
          <EmptyState icon={History} title="No reviews yet" />
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {data.history.map((h) => (
              <li key={h.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium">{h.word}</span>
                <Badge variant={RATING_VARIANT[h.rating as keyof typeof RATING_VARIANT] ?? "secondary"}>{h.rating[0] + h.rating.slice(1).toLowerCase()}</Badge>
                <span className="w-14 text-right text-xs text-muted-foreground">→ {formatInterval(h.intervalAfter)}</span>
                <span className="hidden w-32 text-right text-xs text-muted-foreground sm:inline">
                  {new Date(h.reviewedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </TabsContent>
    </Tabs>
  );
}
