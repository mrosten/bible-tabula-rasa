import React, { useState } from "react";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { queryAgent } from "../lib/api";
import { toast } from "sonner";

export function InterrogationPanel({ sessionId, chaptersProcessed }) {
  const [q, setQ] = useState("");
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);

  const ask = async () => {
    if (!q.trim() || busy) return;
    setBusy(true);
    const question = q.trim();
    setQ("");
    try {
      const r = await queryAgent(sessionId, question);
      setHistory((h) => [{ ...r, question }, ...h]);
    } catch {
      toast.error("Query failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel-elevated rounded-lg p-6" data-testid="interrogation-panel">
      <div className="flex items-baseline justify-between mb-4">
        <div>
          <div className="terminal-text text-zinc-500 uppercase tracking-[0.2em] text-[10px]">
            interrogation_panel
          </div>
          <div className="font-illuminated text-2xl text-zinc-100">
            Speak with the <span className="italic text-gold">consciousness</span>.
          </div>
        </div>
        <span className="terminal-text text-zinc-600 text-[11px]">
          @ chapter {chaptersProcessed}
        </span>
      </div>

      <div className="flex gap-3">
        <Input
          data-testid="interrogation-input"
          placeholder={chaptersProcessed === 0 ? "The agent has read nothing yet…" : "What do you believe is the nature of the divine?"}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && ask()}
          disabled={chaptersProcessed === 0 || busy}
          className="bg-black/40 border-white/10 focus:border-gold/60 h-11 font-illuminated text-base"
        />
        <Button
          data-testid="interrogation-submit"
          onClick={ask}
          disabled={busy || !q.trim() || chaptersProcessed === 0}
          className="bg-gold hover:bg-gold-400 text-black font-medium px-6 h-11"
        >
          {busy ? "…" : "Ask"}
        </Button>
      </div>

      {history.length > 0 && (
        <div className="mt-5 space-y-3 max-h-[300px] overflow-y-auto thin-scroll pr-2">
          {history.map((h) => (
            <div key={h.id} className="hairline rounded-md p-4 bg-black/40">
              <div className="terminal-text text-zinc-500 text-[11px]">
                you · @ chapter {h.chapters_at_query}
              </div>
              <div className="font-illuminated text-zinc-200 text-base mt-0.5">{h.question}</div>
              <div className="divider-illuminated my-3 opacity-40" />
              <div className="terminal-text text-zinc-500 text-[11px]">agent</div>
              <div className="font-illuminated text-gold-soft text-[16px] italic mt-0.5 leading-relaxed">
                {h.answer}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
