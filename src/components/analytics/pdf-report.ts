"use client";

import { formatMinutes } from "@/lib/utils";

export interface PdfReportData {
  userName: string;
  scopeLabel: string;
  from: string;
  to: string;
  summary: [string, string][];
  levels: { name: string; overallPercent: number; totalMinutes: number }[];
  sessions: { date: string; title: string; skill: string; minutes: number; level: string }[];
}

/** Build and download a PDF report client-side (jsPDF + autotable, loaded on demand). */
export async function downloadPdfReport(d: PdfReportData) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const indigo: [number, number, number] = [79, 70, 229];
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("KeepTrack English - Progress report", 40, 50);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`${d.userName} · ${d.scopeLabel} · ${d.from} to ${d.to} · generated ${new Date().toLocaleString()}`, 40, 68);
  doc.setTextColor(0);

  const head = { fillColor: indigo, textColor: 255, fontStyle: "bold" as const };
  autoTable(doc, { startY: 86, head: [["Metric", "Value"]], body: d.summary, headStyles: head, styles: { fontSize: 9 }, theme: "striped" });
  autoTable(doc, {
    head: [["Level", "Overall completion", "Study time"]],
    body: d.levels.map((l) => [l.name, `${l.overallPercent}%`, formatMinutes(l.totalMinutes)]),
    headStyles: head,
    styles: { fontSize: 9 },
    theme: "striped",
  });
  autoTable(doc, {
    head: [["Date", "Self-study hour", "Time", "Level"]],
    body: d.sessions.map((s) => [s.date, s.title, formatMinutes(s.minutes), s.level]),
    headStyles: head,
    styles: { fontSize: 8 },
    theme: "striped",
  });
  doc.save(`keeptrack-report-${d.from}_${d.to}.pdf`);
}
