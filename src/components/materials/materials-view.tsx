"use client";

import { useMemo, useState } from "react";
import { BookOpen, Download, Eye, ExternalLink, FileText, Film, Headphones, Library, Link2, ListMusic, Package, Search, type LucideIcon } from "lucide-react";
import { Badge, EmptyState, NativeSelect, PageHeader } from "@/components/ui/misc";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MATERIAL_TYPES, SKILLS, SKILL_LABELS, type Skill } from "@/lib/constants";
import type { UserMaterialsData } from "@/features/materials/queries";
import { detectMedia, downloadHref, isPreviewable } from "@/lib/media";
import { MaterialViewer, type ViewableMaterial } from "./material-viewer";

const TYPE_META: Record<string, { label: string; icon: LucideIcon }> = {
  LINK: { label: "Link", icon: Link2 },
  DOCUMENT: { label: "Document", icon: FileText },
  VIDEO: { label: "Video", icon: Film },
  AUDIO: { label: "Audio", icon: Headphones },
  BOOK: { label: "Book", icon: BookOpen },
  OTHER: { label: "Other", icon: Package },
};

export function MaterialsView({ data }: { data: UserMaterialsData }) {
  const [q, setQ] = useState("");
  const [level, setLevel] = useState<string>(data.currentLevelId ?? "");
  const [type, setType] = useState("");
  const [skill, setSkill] = useState("");
  const [viewing, setViewing] = useState<ViewableMaterial | null>(null);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return data.materials.filter((m) => {
      if (level === "GLOBAL" ? m.levelId !== null : level && m.levelId !== level && m.levelId !== null) return false;
      if (type && m.type !== type) return false;
      if (skill && m.skill !== skill) return false;
      if (term && !`${m.title} ${m.description ?? ""}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [data.materials, q, level, type, skill]);

  return (
    <div>
      <PageHeader title="Learning Materials" description="Books, audio, video and links from your teachers." />
      <div className="mb-4 flex flex-col gap-2 md:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search materials…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search materials" />
        </div>
        <div className="grid grid-cols-3 gap-2 md:flex">
          <NativeSelect aria-label="Filter by level" value={level} onChange={(e) => setLevel(e.target.value)} className="md:w-40">
            <option value="">All my levels</option>
            {data.levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
            <option value="GLOBAL">General (all levels)</option>
          </NativeSelect>
          <NativeSelect aria-label="Filter by type" value={type} onChange={(e) => setType(e.target.value)} className="md:w-36">
            <option value="">All types</option>
            {MATERIAL_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_META[t]?.label ?? t}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect aria-label="Filter by skill" value={skill} onChange={(e) => setSkill(e.target.value)} className="md:w-36">
            <option value="">All skills</option>
            {SKILLS.map((s) => (
              <option key={s} value={s}>
                {SKILL_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      {data.materials.length === 0 ? (
        <EmptyState icon={Library} title="No materials yet" description="Materials your teachers share appear here." />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title="No materials match your filters" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((m) => {
            const meta = TYPE_META[m.type] ?? TYPE_META.OTHER!;
            const Icon = meta.icon;
            return (
              <article key={m.id} className="flex flex-col rounded-xl border bg-card p-4">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 text-sm font-semibold">{m.title}</h3>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <Badge variant="secondary">{meta.label}</Badge>
                      {m.skill && <Badge variant="violet">{SKILL_LABELS[m.skill as Skill] ?? m.skill}</Badge>}
                      {m.tracks.length > 1 && (
                        <Badge variant="outline">
                          <ListMusic /> {m.tracks.length} tracks
                        </Badge>
                      )}
                      {m.script && (
                        <Badge variant="outline">
                          <FileText /> Script
                        </Badge>
                      )}
                      {m.className ? (
                        <Badge variant="ink">{m.className}</Badge>
                      ) : (
                        <Badge variant={m.levelId === data.currentLevelId ? "default" : "outline"}>{m.levelName ?? "All levels"}</Badge>
                      )}
                    </div>
                  </div>
                </div>
                {m.description && <p className="mt-3 line-clamp-2 text-xs text-muted-foreground sm:line-clamp-3">{m.description}</p>}
                <div className="mt-auto pt-3">
                  {m.href ? (
                    isPreviewable(m.href) ? (
                      <div className="flex gap-2">
                        <Button size="sm" className="flex-1" onClick={() => setViewing({ title: m.title, href: m.href!, script: m.script, tracks: m.tracks })}>
                          <Eye /> View
                        </Button>
                        {detectMedia(m.href).kind === "embed" ? (
                          <Button asChild size="sm" variant="outline" aria-label={`Open ${m.title} on its website`}>
                            <a href={m.href} target="_blank" rel="noopener noreferrer">
                              <ExternalLink />
                            </a>
                          </Button>
                        ) : (
                          <Button asChild size="sm" variant="outline" aria-label={`Download ${m.title}`}>
                            <a href={downloadHref(m.href)} download>
                              <Download />
                            </a>
                          </Button>
                        )}
                      </div>
                    ) : (
                      <Button asChild size="sm" variant="outline" className="w-full">
                        <a href={m.href} target="_blank" rel="noopener noreferrer">
                          <ExternalLink /> {m.isFile ? "Open file" : "Open link"}
                        </a>
                      </Button>
                    )
                  ) : (
                    <p className="text-center text-xs text-muted-foreground">No link attached</p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <MaterialViewer material={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}
