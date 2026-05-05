import React, { useEffect, useState, useCallback } from "react";
import { Button } from "./ui/button";
import { ReadingTimeline } from "./ReadingTimeline";
import { LiveAxiomMap } from "./LiveAxiomMap";
import { SelfCorrectionLog } from "./SelfCorrectionLog";
import { InterrogationPanel } from "./InterrogationPanel";
import { PlasticityMeter } from "./PlasticityMeter";
import { fetchStructure, getSession, processNext } from "../lib/api";
import { toast } from "sonner";

export function SessionDashboard({ sessionId, onBack, onSessionUpdate }) {
  const [data, setData] = useState(null);
  const [structure, setStructure] = useState({ books: [], total_chapters: 1189 });
  const [busy, setBusy] = useState(false);
  const [autoRun, setAutoRun] = useState(false);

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
