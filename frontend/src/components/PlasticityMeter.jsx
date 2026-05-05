import React from "react";

export function PlasticityMeter({ value, internalState, chaptersProcessed, totalChapters }) {
  const pct = Math.max(0, Math.min(1, value || 0));
  const progressPct = (chaptersProcessed / totalChapters) * 100;

  return (
    <div className="panel rounded-lg p-5" data-testid="plasticity-meter">
      <div className="flex items-baseline justify-between mb-4">
        <div className="terminal-text text-zinc-500 uppercase tracking-[0.2em] text-[10px]">
          plasticity · internal_state
        </div>
        <div className="terminal-text text-gold text-sm">{(pct * 100).toFixed(0)}%</div>
      </div>
      <div className="relative h-2 bg-zinc-900 rounded-full overflow-hidden">
        <div
          className="absolute inset-y-0 left-0 bg-gradient-to-r from-emerald-500/70 via-gold to-rose-500/80"
          style={{ width: `${pct * 100}%` }}
        />
        <div className="absolute inset-0 flex justify-between px-1 items-center pointer-events-none">
          {[...Array(11)].map((_, i) => (
            <div key={i} className="w-px h-1.5 bg-black/40" />
          ))}
        </div>
      </div>
      <div className="flex justify-between mt-1 terminal-text text-[10px] text-zinc-600">
        <span>crystallized</span>
        <span>plastic</span>
      </div>

      <div className="mt-5">
        <div className="terminal-text text-zinc-500 uppercase tracking-widest text-[10px] mb-1">
          declared internal state
        </div>
        <div className="font-illuminated italic text-zinc-200 text-[15px] leading-snug min-h-[44px]">
          “{internalState || "Pre-genesis. Empty slate."}”
        </div>
      </div>

      <div className="mt-5">
        <div className="flex justify-between terminal-text text-[10px] text-zinc-600 mb-1">
          <span>chapters processed</span>
          <span>{chaptersProcessed} / {totalChapters}</span>
        </div>
        <div className="h-1 bg-zinc-900 rounded">
          <div className="h-full bg-gold rounded" style={{ width: `${progressPct}%` }} />
        </div>
      </div>
    </div>
  );
}
