import React from "react";
import { Badge } from "./ui/badge";

const CATEGORY_COLORS = {
  reality: "border-blue-500/30 text-blue-300 bg-blue-500/10",
  morality: "border-rose-500/30 text-rose-300 bg-rose-500/10",
  divine: "border-yellow-500/40 text-yellow-200 bg-yellow-500/10",
  self: "border-emerald-500/30 text-emerald-300 bg-emerald-500/10",
  society: "border-violet-500/30 text-violet-300 bg-violet-500/10",
  cosmology: "border-cyan-500/30 text-cyan-300 bg-cyan-500/10",
  causality: "border-orange-500/30 text-orange-300 bg-orange-500/10",
};

export function LiveAxiomMap({ axioms }) {
  const groups = axioms.reduce((acc, a) => {
    (acc[a.category] ||= []).push(a);
    return acc;
  }, {});
  const orderedCats = ["divine", "reality", "morality", "self", "society", "cosmology", "causality"];

  return (
    <div className="panel-elevated rounded-lg p-6 relative overflow-hidden" data-testid="axiom-map">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.04] mix-blend-screen"
        style={{
          backgroundImage:
            "url('https://images.unsplash.com/photo-1647356161576-4e80c6619a0e?crop=entropy&cs=srgb&fm=jpg&q=60&w=1400')",
          backgroundSize: "cover",
        }}
      />
      <div className="relative">
        <div className="flex items-baseline justify-between mb-5">
          <div>
            <div className="terminal-text text-zinc-500 uppercase tracking-[0.2em] text-[10px]">
              internal_axiom_map
            </div>
            <div className="font-illuminated text-3xl text-zinc-100 mt-1">
              The Worldview, <span className="italic text-gold">crystallizing</span>.
            </div>
          </div>
          <div className="terminal-text text-zinc-500 text-sm">
            <span className="text-gold">{axioms.length}</span> propositions
          </div>
        </div>

        {axioms.length === 0 ? (
          <div className="text-center py-20 font-illuminated italic text-zinc-600 text-2xl">
            The slate is empty. Begin processing the first chapter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {orderedCats.flatMap((cat) =>
              (groups[cat] || []).map((a, i) => (
                <div
                  key={a.id}
                  data-testid={`axiom-${a.id}`}
                  className="hairline rounded-md p-3 bg-black/30 hover:border-gold/30 transition-all animate-fade-in-up"
                  style={{ animationDelay: `${i * 30}ms` }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className={`px-2 py-0.5 rounded text-[10px] uppercase tracking-wider border ${CATEGORY_COLORS[a.category] || "border-zinc-600 text-zinc-400"}`}>
                      {a.category}
                    </span>
                    <span className="terminal-text text-zinc-600 text-[10px]">
                      {a.chapter_ref}
                    </span>
                  </div>
                  <div className="font-illuminated text-zinc-100 text-[15px] leading-snug">
                    {a.statement}
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1 h-0.5 bg-zinc-800 rounded">
                      <div
                        className="h-full bg-gold/70 rounded"
                        style={{ width: `${(a.confidence || 0.7) * 100}%` }}
                      />
                    </div>
                    <span className="terminal-text text-zinc-500 text-[10px]">
                      {(a.confidence || 0.7).toFixed(2)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
