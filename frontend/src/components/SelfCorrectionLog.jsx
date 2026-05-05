import React, { useEffect, useRef } from "react";

export function SelfCorrectionLog({ entries }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [entries]);

  return (
    <div className="panel rounded-lg p-5 h-full flex flex-col" data-testid="correction-log">
      <div className="flex items-center justify-between mb-3">
        <div>
          <div className="terminal-text text-zinc-500 uppercase tracking-[0.2em] text-[10px]">
            self_correction_log
          </div>
          <div className="font-illuminated text-xl text-zinc-100">Confirmations & Contradictions</div>
        </div>
        <div className="terminal-text text-zinc-600 text-[11px]">{entries.length} events</div>
      </div>
      <div
        ref={ref}
        className="flex-1 min-h-[280px] max-h-[460px] overflow-y-auto thin-scroll bg-black/40 hairline rounded-md p-4 terminal-text"
      >
        {entries.length === 0 ? (
          <div className="text-zinc-700 italic">// no events yet — agent is pre-genesis</div>
        ) : (
          entries.map((e) => (
            <div key={e.id} className="mb-3 leading-relaxed">
              <span className="text-zinc-700">[{e.chapter_ref}]</span>{" "}
              {e.kind === "confirmation" && (
                <>
                  <span className="text-emerald-400">+ CONFIRM</span>{" "}
                  <span className="text-zinc-300">"{e.axiom}"</span>{" "}
                  <span className="text-zinc-600">→ {e.evidence}</span>
                </>
              )}
              {e.kind === "contradiction" && (
                <>
                  <span className="text-rose-400">⚠ CONTRADICT</span>{" "}
                  <span className="text-zinc-300">"{e.axiom}"</span>{" "}
                  <span className="text-zinc-500">→ revised: {e.revision}</span>{" "}
                  <span className="text-zinc-600">({e.evidence})</span>
                </>
              )}
              {e.kind === "summary" && (
                <>
                  <span className="text-gold-soft">∮ SUMMARY</span>{" "}
                  <span className="text-zinc-400 italic font-serif text-sm">{e.text}</span>
                </>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
