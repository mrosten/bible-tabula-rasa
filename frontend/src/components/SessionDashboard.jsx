import React, { useEffect, useState, useCallback } from "react";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Download, Sparkles } from "lucide-react";
import { ReadingTimeline } from "./ReadingTimeline";
import { LiveAxiomMap } from "./LiveAxiomMap";
import { SelfCorrectionLog } from "./SelfCorrectionLog";
import { InterrogationPanel } from "./InterrogationPanel";
import { PlasticityMeter } from "./PlasticityMeter";
import { DialecticDialog } from "./DialecticDialog";
import { fetchStructure, getSession, processNext } from "../lib/api";
import { API } from "../lib/api";
import { toast } from "sonner";

export function SessionDashboard({ sessionId, onBack, onSessionUpdate }) {
  const [data, setData] = useState(null);
  const [structure, setStructure] = useState({ books: [], total_chapters: 1189 });
  const [busy, setBusy] = useState(false);
  const [autoRun, setAutoRun] = useState(false);
  const [dialecticOpen, setDialecticOpen] = useState(false);

  const refresh = useCallback(async () => {
    const d = await getSession(sessionId);
    setData(d);
    onSessionUpdate?.(d.session);
    return d;
  }, [sessionId, onSessionUpdate]);

  useEffect(() => {
    fetchStructure().then(setStructure).catch(() => {});
    refresh().catch(() => toast.error("Failed to load session"));
  }, [refresh]);

  const advance = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await processNext(sessionId);
      toast.success(`Processed ${r.chapter_ref}`);
      await refresh();
      return r;
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Processing failed");
      setAutoRun(false);
      return null;
    } finally {
      setBusy(false);
    }
  }, [busy, sessionId, refresh]);

  // Auto-run loop
  useEffect(() => {
    if (!autoRun || busy) return;
    const t = setTimeout(() => { advance(); }, 600);
    return () => clearTimeout(t);
  }, [autoRun, busy, advance, data]);

  if (!data) {
    return (
      <div className="max-w-[1480px] mx-auto px-6 py-16 text-center">
        <div className="font-illuminated text-zinc-600 italic text-2xl">Loading consciousness…</div>
      </div>
    );
  }

  const s = data.session;
  return (
    <div className="max-w-[1480px] mx-auto px-6 py-6">
      <div className="flex items-center justify-between mb-6">
        <button
          data-testid="back-to-genesis-btn"
          onClick={onBack}
          className="terminal-text text-zinc-500 hover:text-gold transition-colors"
        >
          ← back to genesis console
        </button>
        <div className="flex items-center gap-3">
          <Button
            data-testid="dialectic-open-btn"
            onClick={() => setDialecticOpen(true)}
            disabled={!data || data.session.chapters_processed === 0}
            variant="outline"
            className="border-emerald-500/30 hover:border-emerald-400/60 hover:text-emerald-300 text-emerald-200 gap-2 bg-emerald-500/5"
          >
            <Sparkles className="w-3.5 h-3.5" /> auto-think
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                data-testid="export-btn"
                variant="outline"
                disabled={s.chapters_processed === 0}
                className="border-white/10 hover:border-gold/50 hover:text-gold gap-2"
              >
                <Download className="w-3.5 h-3.5" /> export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="bg-zinc-950 border-white/10 text-zinc-200"
              align="end"
            >
              <DropdownMenuItem
                data-testid="export-markdown"
                onClick={() => window.open(`${API}/sessions/${s.id}/export?format=markdown`, "_blank")}
                className="cursor-pointer focus:bg-gold/10 focus:text-gold"
              >
                <span className="font-illuminated italic mr-2">Markdown</span>
                <span className="terminal-text text-zinc-500 text-[10px]">human-readable</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                data-testid="export-json"
                onClick={() => window.open(`${API}/sessions/${s.id}/export?format=json`, "_blank")}
                className="cursor-pointer focus:bg-gold/10 focus:text-gold"
              >
                <span className="font-illuminated italic mr-2">JSON</span>
                <span className="terminal-text text-zinc-500 text-[10px]">machine-readable</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            data-testid="auto-run-toggle"
            variant="outline"
            onClick={() => setAutoRun((a) => !a)}
            className={`border-white/10 hover:border-gold/50 ${autoRun ? "bg-gold/10 text-gold border-gold/40" : ""}`}
          >
            {autoRun ? "⏸ pause auto-read" : "▶ auto-read"}
          </Button>
          <Button
            data-testid="advance-chapter-btn"
            onClick={advance}
            disabled={busy || s.chapters_processed >= structure.total_chapters}
            className="bg-gold hover:bg-gold-400 text-black font-medium px-6"
          >
            {busy
              ? "Reading…"
              : s.chapters_processed >= structure.total_chapters
                ? "Canon complete"
                : `Advance →  ${nextRefLabel(structure.books, s.chapters_processed)}`}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-3">
          <ReadingTimeline
            books={structure.books}
            chaptersProcessed={s.chapters_processed}
            lastChapterRef={s.last_chapter_ref}
          />
        </div>
        <div className="xl:col-span-9 space-y-6">
          <PlasticityMeter
            value={s.plasticity}
            internalState={s.last_internal_state}
            chaptersProcessed={s.chapters_processed}
            totalChapters={structure.total_chapters}
          />
          <LiveAxiomMap axioms={data.axioms} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SelfCorrectionLog entries={data.log} />
            <InterrogationPanel
              sessionId={sessionId}
              chaptersProcessed={s.chapters_processed}
            />
          </div>
        </div>
      </div>

      <DialecticDialog
        open={dialecticOpen}
        onOpenChange={setDialecticOpen}
        sessionId={sessionId}
        chaptersProcessed={s.chapters_processed}
        onEmergentAxiom={() => refresh()}
      />
    </div>
  );
}

function nextRefLabel(books, processed) {
  let idx = 0;
  for (const b of books) {
    if (processed < idx + b.chapters) {
      return `${b.name} ${processed - idx + 1}`;
    }
    idx += b.chapters;
  }
  return "—";
}
