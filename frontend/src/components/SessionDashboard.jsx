import React, { useEffect, useState, useCallback, lazy, Suspense } from "react";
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
import { fetchStructure, getSession, processNext, loadOlderAxioms, loadOlderLog } from "../lib/api";
import { API } from "../lib/api";
import { useIsMobile } from "../lib/useIsMobile";
import { toast } from "sonner";

const DialecticDialog = lazy(() =>
  import("./DialecticDialog").then((m) => ({ default: m.DialecticDialog }))
);

export function SessionDashboard({ sessionId, onBack, onSessionUpdate }) {
  const isMobile = useIsMobile();
  const [session, setSession] = useState(null);
  const [axioms, setAxioms] = useState([]);
  const [log, setLog] = useState([]);
  const [counts, setCounts] = useState({ axioms: 0, log: 0, chapters: 0 });
  const [hasMore, setHasMore] = useState({ axioms: false, log: false });
  const [oldestIdx, setOldestIdx] = useState({ axioms: null, log: null });
  const [structure, setStructure] = useState({ books: [], total_chapters: 1189 });
  const [busy, setBusy] = useState(false);
  const [autoRun, setAutoRun] = useState(false);
  const [dialecticOpen, setDialecticOpen] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState({ axioms: false, log: false });

  // Initial load — fetch only the most recent 300 items
  const initialLoad = useCallback(async () => {
    const d = await getSession(sessionId, { limit: 300 });
    setSession(d.session);
    setAxioms(d.axioms || []);
    setLog(d.log || []);
    setCounts(d.counts || { axioms: 0, log: 0, chapters: 0 });
    setHasMore(d.has_more || { axioms: false, log: false });
    setOldestIdx({
      axioms: d.axioms?.[0]?.chapter_index ?? null,
      log: d.log?.[0]?.chapter_index ?? null,
    });
    onSessionUpdate?.(d.session);
    return d;
  }, [sessionId, onSessionUpdate]);

  useEffect(() => {
    fetchStructure().then(setStructure).catch(() => {});
    initialLoad().catch(() => toast.error("Failed to load session"));
  }, [initialLoad]);

  // Append deltas from process-next WITHOUT re-fetching everything
  const applyDelta = useCallback((r) => {
    setSession((prev) => prev ? ({
      ...prev,
      chapters_processed: r.chapters_processed,
      last_chapter_ref: r.chapter_ref,
      plasticity: r.plasticity,
      last_internal_state: r.internal_state,
      last_summary: r.summary,
    }) : prev);
    if (r.new_axioms?.length) {
      setAxioms((prev) => [...prev, ...r.new_axioms]);
      setCounts((c) => ({ ...c, axioms: c.axioms + r.new_axioms.length }));
    }
    if (r.log_entries?.length) {
      setLog((prev) => [...prev, ...r.log_entries]);
      setCounts((c) => ({ ...c, log: c.log + r.log_entries.length }));
    }
    setCounts((c) => ({ ...c, chapters: c.chapters + 1 }));
    onSessionUpdate?.({
      id: sessionId,
      chapters_processed: r.chapters_processed,
      last_chapter_ref: r.chapter_ref,
      plasticity: r.plasticity,
    });
  }, [onSessionUpdate, sessionId]);

  const advance = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await processNext(sessionId);
      toast.success(`Processed ${r.chapter_ref}`);
      applyDelta(r);
      return r;
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Processing failed");
      setAutoRun(false);
      return null;
    } finally {
      setBusy(false);
    }
  }, [busy, sessionId, applyDelta]);

  // Auto-run loop
  useEffect(() => {
    if (!autoRun || busy) return;
    const t = setTimeout(() => { advance(); }, 600);
    return () => clearTimeout(t);
  }, [autoRun, busy, advance, counts.chapters]);

  const onLoadOlderAxioms = useCallback(async () => {
    if (!hasMore.axioms || loadingOlder.axioms) return;
    setLoadingOlder((l) => ({ ...l, axioms: true }));
    try {
      const before = oldestIdx.axioms ?? 0;
      const r = await loadOlderAxioms(sessionId, before, 200);
      setAxioms((prev) => [...r.items, ...prev]);
      setHasMore((h) => ({ ...h, axioms: r.has_more }));
      setOldestIdx((o) => ({ ...o, axioms: r.oldest_loaded_chapter_index ?? o.axioms }));
    } catch { toast.error("Failed to load older axioms"); }
    finally { setLoadingOlder((l) => ({ ...l, axioms: false })); }
  }, [sessionId, hasMore.axioms, loadingOlder.axioms, oldestIdx.axioms]);

  const onLoadOlderLog = useCallback(async () => {
    if (!hasMore.log || loadingOlder.log) return;
    setLoadingOlder((l) => ({ ...l, log: true }));
    try {
      const before = oldestIdx.log ?? 0;
      const r = await loadOlderLog(sessionId, before, 200);
      setLog((prev) => [...r.items, ...prev]);
      setHasMore((h) => ({ ...h, log: r.has_more }));
      setOldestIdx((o) => ({ ...o, log: r.oldest_loaded_chapter_index ?? o.log }));
    } catch { toast.error("Failed to load older log entries"); }
    finally { setLoadingOlder((l) => ({ ...l, log: false })); }
  }, [sessionId, hasMore.log, loadingOlder.log, oldestIdx.log]);

  // When a dialectic emits a new emergent axiom, append it incrementally
  const onEmergentAxiom = useCallback((ax) => {
    setAxioms((prev) => [...prev, ax]);
    setCounts((c) => ({ ...c, axioms: c.axioms + 1 }));
  }, []);

  if (!session) {
    return (
      <div className="max-w-[1480px] mx-auto px-6 py-16 text-center">
        <div className="font-illuminated text-zinc-600 italic text-2xl">Loading consciousness…</div>
      </div>
    );
  }

  const s = session;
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
            disabled={s.chapters_processed === 0}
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
            isMobile={isMobile}
          />
        </div>
        <div className="xl:col-span-9 space-y-6">
          <PlasticityMeter
            value={s.plasticity}
            internalState={s.last_internal_state}
            chaptersProcessed={s.chapters_processed}
            totalChapters={structure.total_chapters}
          />
          {isMobile ? (
            <MobileTabs
              axioms={axioms}
              counts={counts}
              hasMore={hasMore}
              onLoadOlderAxioms={onLoadOlderAxioms}
              onLoadOlderLog={onLoadOlderLog}
              loadingOlder={loadingOlder}
              log={log}
              sessionId={sessionId}
              chaptersProcessed={s.chapters_processed}
            />
          ) : (
            <>
              <LiveAxiomMap
                axioms={axioms}
                totalCount={counts.axioms}
                hasMore={hasMore.axioms}
                onLoadOlder={onLoadOlderAxioms}
                loadingOlder={loadingOlder.axioms}
                isMobile={false}
              />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <SelfCorrectionLog
                  entries={log}
                  totalCount={counts.log}
                  hasMore={hasMore.log}
                  onLoadOlder={onLoadOlderLog}
                  loadingOlder={loadingOlder.log}
                  isMobile={false}
                />
                <InterrogationPanel
                  sessionId={sessionId}
                  chaptersProcessed={s.chapters_processed}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {dialecticOpen && (
        <Suspense fallback={null}>
          <DialecticDialog
            open={dialecticOpen}
            onOpenChange={setDialecticOpen}
            sessionId={sessionId}
            chaptersProcessed={s.chapters_processed}
            onEmergentAxiom={onEmergentAxiom}
          />
        </Suspense>
      )}
    </div>
  );
}

function MobileTabs({ axioms, counts, hasMore, onLoadOlderAxioms, onLoadOlderLog, loadingOlder, log, sessionId, chaptersProcessed }) {
  const [tab, setTab] = useState("axioms"); // axioms | log | ask
  const tabs = [
    { id: "axioms", label: "axioms", count: counts.axioms },
    { id: "log", label: "log", count: counts.log },
    { id: "ask", label: "ask", count: null },
  ];
  return (
    <div data-testid="mobile-tabs">
      <div className="flex gap-1 mb-3 sticky top-16 z-20 bg-black/95 py-2 border-b border-white/5">
        {tabs.map((t) => (
          <button
            key={t.id}
            data-testid={`mobile-tab-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`flex-1 px-3 py-2 rounded text-[12px] uppercase tracking-wider terminal-text transition-colors ${
              tab === t.id
                ? "bg-gold/15 text-gold border border-gold/40"
                : "border border-white/10 text-zinc-500 hover:text-zinc-300"
            }`}
          >
            {t.label}
            {t.count != null && <span className="ml-1 opacity-60">{t.count}</span>}
          </button>
        ))}
      </div>
      {tab === "axioms" && (
        <LiveAxiomMap
          axioms={axioms}
          totalCount={counts.axioms}
          hasMore={hasMore.axioms}
          onLoadOlder={onLoadOlderAxioms}
          loadingOlder={loadingOlder.axioms}
          isMobile={true}
        />
      )}
      {tab === "log" && (
        <SelfCorrectionLog
          entries={log}
          totalCount={counts.log}
          hasMore={hasMore.log}
          onLoadOlder={onLoadOlderLog}
          loadingOlder={loadingOlder.log}
          isMobile={true}
        />
      )}
      {tab === "ask" && (
        <InterrogationPanel
          sessionId={sessionId}
          chaptersProcessed={chaptersProcessed}
        />
      )}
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
