import React, { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { api } from "../lib/api";
import { toast } from "sonner";

const VOICE_META = {
  synthesizer: {
    label: "Synthesizer",
    color: "text-gold",
    accent: "border-gold/40",
    bg: "bg-gold/5",
    glyph: "✦",
  },
  skeptic: {
    label: "Skeptic",
    color: "text-blue-300",
    accent: "border-blue-400/30",
    bg: "bg-blue-500/5",
    glyph: "✧",
  },
  moderator: {
    label: "Emergent",
    color: "text-emerald-300",
    accent: "border-emerald-400/40",
    bg: "bg-emerald-500/10",
    glyph: "∴",
  },
};

export function DialecticDialog({ open, onOpenChange, sessionId, chaptersProcessed, onEmergentAxiom }) {
  const [topicInput, setTopicInput] = useState("");
  const [dialectic, setDialectic] = useState(null);
  const [turns, setTurns] = useState([]);
  const [busy, setBusy] = useState(false);
  const [autoRun, setAutoRun] = useState(false);
  const [maxTurns, setMaxTurns] = useState(8);
  const scrollRef = useRef(null);
  const stickRef = useRef(true);

  // Reset on close
  useEffect(() => {
    if (!open) {
      setDialectic(null);
      setTurns([]);
      setAutoRun(false);
      setBusy(false);
      setTopicInput("");
    }
  }, [open]);

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current && stickRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [turns.length]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const start = async (autoTopic) => {
    if (busy) return;
    setBusy(true);
    try {
      const body = autoTopic ? {} : { topic: topicInput.trim() };
      const d = await api.post(`/sessions/${sessionId}/dialectic/start`, body).then(r => r.data);
      setDialectic(d);
      setTurns([]);
      toast.success(d.topic_auto ? "Topic auto-picked from internal tension" : "Dialectic begun");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Failed to start dialectic");
    } finally {
      setBusy(false);
    }
  };

  const nextTurn = async () => {
    if (!dialectic || busy) return null;
    setBusy(true);
    try {
      const r = await api.post(`/dialectics/${dialectic.id}/turn`).then(x => x.data);
      const newTurns = [r.turn, ...(r.moderator_turn ? [r.moderator_turn] : [])];
      setTurns(prev => [...prev, ...newTurns]);
      if (r.emergent_axiom) {
        toast.success("Emergent axiom surfaced!");
        onEmergentAxiom?.(r.emergent_axiom);
      }
      return r;
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Turn failed");
      setAutoRun(false);
      return null;
    } finally {
      setBusy(false);
    }
  };

  // Auto-run loop
  useEffect(() => {
    if (!autoRun || !dialectic || busy) return;
    const voiceTurns = turns.filter(t => t.voice !== "moderator").length;
    if (voiceTurns >= maxTurns) {
      setAutoRun(false);
      toast.info(`Reached ${maxTurns} turns. Pausing.`);
      return;
    }
    const t = setTimeout(() => { nextTurn(); }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun, busy, turns.length, dialectic]);

  const stop = async () => {
    setAutoRun(false);
    if (dialectic) {
      try { await api.post(`/dialectics/${dialectic.id}/stop`); } catch {}
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="dialectic-dialog"
        className="max-w-4xl bg-zinc-950 border-white/10 text-zinc-100 p-0 overflow-hidden"
      >
        <DialogHeader className="px-6 pt-6 pb-3 border-b border-white/5">
          <div className="terminal-text text-zinc-500 uppercase tracking-[0.2em] text-[10px]">
            auto-think · dialectic mode
          </div>
          <DialogTitle className="font-illuminated text-3xl text-zinc-100 leading-tight">
            Two voices. <span className="italic text-gold">One mind.</span>
          </DialogTitle>
          <DialogDescription className="text-zinc-500 terminal-text text-[12px] leading-relaxed">
            The agent splits into a Synthesizer and a Skeptic and argues with itself using only what it
            has read. Where they reach genuine convergence, an <span className="text-emerald-400">emergent axiom</span> is added to the worldview.
          </DialogDescription>
        </DialogHeader>

        {/* Pre-start: topic input */}
        {!dialectic ? (
          <div className="p-6 space-y-4">
            <div>
              <label className="terminal-text text-zinc-400 uppercase tracking-widest text-[10px]">
                topic of internal dialogue (optional)
              </label>
              <Input
                data-testid="dialectic-topic-input"
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                placeholder="e.g. What does it mean for the divine to 'rest'?"
                className="mt-2 bg-black/40 border-white/10 focus:border-gold/60 font-illuminated text-base h-11"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                data-testid="dialectic-start-custom"
                onClick={() => start(false)}
                disabled={busy || !topicInput.trim()}
                className="bg-gold hover:bg-gold-400 text-black font-medium px-6 h-10"
              >
                Begin with this topic
              </Button>
              <Button
                data-testid="dialectic-start-auto"
                onClick={() => start(true)}
                disabled={busy}
                variant="outline"
                className="border-white/10 hover:border-gold/50 hover:text-gold h-10"
              >
                {busy ? "thinking…" : "✦ auto-pick a tension from my axioms"}
              </Button>
              <span className="terminal-text text-zinc-600 text-[11px] ml-auto">
                @ chapter {chaptersProcessed}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col h-[640px]">
            {/* Topic banner */}
            <div className="px-6 py-3 border-b border-white/5 bg-black/40">
              <div className="terminal-text text-zinc-500 uppercase tracking-widest text-[10px]">
                topic {dialectic.topic_auto && <span className="text-gold">· auto-picked</span>}
              </div>
              <div className="font-illuminated italic text-gold-soft text-[16px] leading-snug">
                {dialectic.topic}
              </div>
            </div>

            {/* Transcript */}
            <div
              ref={scrollRef}
              onScroll={onScroll}
              data-testid="dialectic-transcript"
              className="flex-1 overflow-y-auto thin-scroll px-6 py-5 space-y-4"
            >
              {turns.length === 0 && (
                <div className="text-center font-illuminated italic text-zinc-600 py-12">
                  Click <span className="text-gold">next turn</span> to let the synthesizer speak first.
                </div>
              )}
              {turns.map((t) => {
                const meta = VOICE_META[t.voice] || VOICE_META.synthesizer;
                const isMod = t.voice === "moderator";
                return (
                  <div
                    key={t.id}
                    data-testid={`dialectic-turn-${t.id}`}
                    className={`hairline rounded-md p-4 ${meta.accent} ${meta.bg} animate-fade-in-up`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <span className={`${meta.color} font-bold text-lg leading-none`}>{meta.glyph}</span>
                      <span className={`terminal-text uppercase tracking-[0.2em] text-[10px] ${meta.color}`}>
                        {meta.label}
                      </span>
                      {isMod && (
                        <span className="terminal-text text-emerald-300 text-[10px] ml-auto">
                          + new axiom emitted
                        </span>
                      )}
                    </div>
                    <div
                      className={
                        isMod
                          ? "font-illuminated italic text-emerald-100 text-[15px] leading-relaxed"
                          : t.voice === "synthesizer"
                            ? "font-illuminated italic text-zinc-100 text-[16px] leading-relaxed"
                            : "font-sans text-zinc-200 text-[14px] leading-relaxed"
                      }
                    >
                      {t.text}
                    </div>
                  </div>
                );
              })}
              {busy && (
                <div className="terminal-text text-zinc-500 text-[12px] flex items-center gap-2 pl-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold animate-flicker" />
                  thinking…
                </div>
              )}
            </div>

            {/* Controls */}
            <div className="px-6 py-4 border-t border-white/5 bg-black/40 flex flex-wrap items-center gap-3">
              <Button
                data-testid="dialectic-next-btn"
                onClick={nextTurn}
                disabled={busy || autoRun}
                className="bg-gold hover:bg-gold-400 text-black font-medium px-5 h-9"
              >
                next turn →
              </Button>
              <Button
                data-testid="dialectic-auto-btn"
                onClick={() => setAutoRun(a => !a)}
                disabled={busy && !autoRun}
                variant="outline"
                className={`h-9 ${autoRun ? "bg-gold/10 text-gold border-gold/40" : "border-white/10 hover:border-gold/50"}`}
              >
                {autoRun ? "⏸ pause" : `▶ auto-run ${maxTurns}`}
              </Button>
              <div className="flex items-center gap-1 terminal-text text-[10px] uppercase tracking-wider text-zinc-600">
                <span>limit:</span>
                {[4, 8, 16].map(n => (
                  <button
                    key={n}
                    data-testid={`dialectic-limit-${n}`}
                    onClick={() => setMaxTurns(n)}
                    className={`px-2 py-1 rounded border ${maxTurns === n ? "border-gold/40 text-gold" : "border-white/10 hover:border-white/30 text-zinc-500"}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="flex-1" />
              <span className="terminal-text text-zinc-500 text-[11px]">
                <span className="text-gold">{turns.filter(t => t.voice !== "moderator").length}</span>
                <span className="text-zinc-600"> turns · </span>
                <span className="text-emerald-400">{turns.filter(t => t.voice === "moderator").length}</span>
                <span className="text-zinc-600"> emergent</span>
              </span>
              <Button
                data-testid="dialectic-stop-btn"
                onClick={stop}
                variant="outline"
                className="border-white/10 hover:border-rose-400/50 hover:text-rose-300 h-9 text-[12px]"
              >
                end &amp; close
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
