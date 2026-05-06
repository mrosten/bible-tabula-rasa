import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Search, LayoutGrid, List } from "lucide-react";
import { Input } from "./ui/input";
import { Slider } from "./ui/slider";
import { Button } from "./ui/button";

const CATEGORY_COLORS = {
  reality: "border-blue-500/30 text-blue-300 bg-blue-500/10",
  morality: "border-rose-500/30 text-rose-300 bg-rose-500/10",
  divine: "border-yellow-500/40 text-yellow-200 bg-yellow-500/10",
  self: "border-emerald-500/30 text-emerald-300 bg-emerald-500/10",
  society: "border-violet-500/30 text-violet-300 bg-violet-500/10",
  cosmology: "border-cyan-500/30 text-cyan-300 bg-cyan-500/10",
  causality: "border-orange-500/30 text-orange-300 bg-orange-500/10",
};
const CAT_ORDER = ["divine", "reality", "morality", "self", "society", "cosmology", "causality"];
const PER_GROUP_CAP_DESKTOP = 40;
const PER_GROUP_CAP_MOBILE = 12;

const AxiomCard = React.memo(function AxiomCard({ a }) {
  return (
    <div
      data-testid={`axiom-${a.id}`}
      className="hairline rounded-md p-3 bg-black/30 hover:border-gold/30 transition-colors"
    >
      <div className="flex items-center justify-between mb-2">
        <span
          className={`px-2 py-0.5 rounded text-[10px] uppercase tracking-wider border ${CATEGORY_COLORS[a.category] || "border-zinc-600 text-zinc-400"}`}
        >
          {a.category}
        </span>
        <div className="flex items-center gap-1.5">
          {a.provenance === "dialectic" && (
            <span className="px-1.5 py-0.5 rounded text-[9px] uppercase tracking-wider border border-emerald-400/40 text-emerald-300 bg-emerald-500/10">
              ∴ emergent
            </span>
          )}
          <span className="terminal-text text-zinc-600 text-[10px]">{a.chapter_ref}</span>
        </div>
      </div>
      <div className="font-illuminated text-zinc-100 text-[15px] leading-snug">{a.statement}</div>
      <div className="mt-2 flex items-center gap-2">
        <div className="flex-1 h-0.5 bg-zinc-800 rounded">
          <div className="h-full bg-gold/70 rounded" style={{ width: `${(a.confidence || 0.7) * 100}%` }} />
        </div>
        <span className="terminal-text text-zinc-500 text-[10px]">
          {(a.confidence || 0.7).toFixed(2)}
        </span>
      </div>
    </div>
  );
});

const AxiomRow = React.memo(function AxiomRow({ a }) {
  return (
    <li
      data-testid={`axiom-${a.id}`}
      className="flex items-center gap-3 px-3 py-2 hover:bg-white/5"
    >
      <span
        className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] uppercase tracking-wider border ${CATEGORY_COLORS[a.category] || "border-zinc-600 text-zinc-400"}`}
      >
        {a.category}
      </span>
      {a.provenance === "dialectic" && (
        <span className="shrink-0 px-1 py-0.5 rounded text-[9px] uppercase tracking-wider border border-emerald-400/40 text-emerald-300">
          ∴
        </span>
      )}
      <span className="font-illuminated text-zinc-200 text-[14px] flex-1 truncate">{a.statement}</span>
      <span className="terminal-text text-zinc-600 text-[10px] shrink-0">{a.chapter_ref}</span>
      <span className="terminal-text text-gold/80 text-[10px] shrink-0 w-9 text-right">
        {(a.confidence || 0.7).toFixed(2)}
      </span>
    </li>
  );
});

export function LiveAxiomMap({ axioms, totalCount = 0, hasMore = false, onLoadOlder, loadingOlder = false, isMobile = false }) {
  const PER_GROUP_CAP = isMobile ? PER_GROUP_CAP_MOBILE : PER_GROUP_CAP_DESKTOP;
  const [groupBy, setGroupBy] = useState("category");
  const [sortBy, setSortBy] = useState("chapter");
  const [search, setSearch] = useState("");
  const [minConf, setMinConf] = useState(0);
  const [view, setView] = useState(isMobile ? "compact" : "detailed");
  const [activeCats, setActiveCats] = useState(() => new Set(CAT_ORDER));
  const [collapsed, setCollapsed] = useState(() => (isMobile ? { __all__: true } : {}));
  const [expanded, setExpanded] = useState({});

  const counts = useMemo(() => {
    const c = {};
    for (const a of axioms) c[a.category] = (c[a.category] || 0) + 1;
    return c;
  }, [axioms]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return axioms.filter((a) => {
      if (!activeCats.has(a.category)) return false;
      if ((a.confidence || 0) < minConf) return false;
      if (!q) return true;
      return [a.statement, a.category, a.chapter_ref].filter(Boolean).join(" ").toLowerCase().includes(q);
    });
  }, [axioms, activeCats, minConf, search]);

  const sortItems = (arr) => {
    const cp = [...arr];
    if (sortBy === "confidence") cp.sort((a, b) => (b.confidence || 0) - (a.confidence || 0));
    else cp.sort((a, b) => a.chapter_index - b.chapter_index);
    return cp;
  };

  const groups = useMemo(() => {
    const map = new Map();
    if (groupBy === "category") {
      for (const a of visible) {
        if (!map.has(a.category)) map.set(a.category, { key: a.category, label: a.category, items: [] });
        map.get(a.category).items.push(a);
      }
      // ordered by CAT_ORDER
      return CAT_ORDER.filter((c) => map.has(c)).map((c) => {
        const g = map.get(c);
        return { ...g, items: sortItems(g.items) };
      });
    }
    if (groupBy === "chapter") {
      for (const a of visible) {
        const k = `${a.chapter_index}::${a.chapter_ref}`;
        if (!map.has(k)) map.set(k, { key: k, label: a.chapter_ref, idx: a.chapter_index, items: [] });
        map.get(k).items.push(a);
      }
      return Array.from(map.values())
        .sort((a, b) => a.idx - b.idx)
        .map((g) => ({ ...g, items: sortItems(g.items) }));
    }
    // confidence buckets
    const buckets = [
      { key: "high", label: "High confidence (≥ 0.85)", test: (c) => c >= 0.85 },
      { key: "med", label: "Medium (0.6 – 0.85)", test: (c) => c >= 0.6 && c < 0.85 },
      { key: "low", label: "Low (< 0.6)", test: (c) => c < 0.6 },
    ];
    return buckets
      .map((b) => ({
        key: b.key,
        label: b.label,
        items: sortItems(visible.filter((a) => b.test(a.confidence || 0))),
      }))
      .filter((g) => g.items.length > 0);
  }, [visible, groupBy, sortBy]);

  const toggleCat = (c) => {
    setActiveCats((prev) => {
      const n = new Set(prev);
      n.has(c) ? n.delete(c) : n.add(c);
      return n;
    });
  };

  const toggleAll = (action) => {
    if (action === "expand") setCollapsed({});
    else {
      setCollapsed({ __all__: true });
    }
  };

  return (
    <div className="panel-elevated rounded-lg p-6 relative" data-testid="axiom-map">
      <div className="relative">
        <div className="flex items-baseline justify-between mb-4 gap-4">
          <div>
            <div className="terminal-text text-zinc-500 uppercase tracking-[0.2em] text-[10px]">
              internal_axiom_map
            </div>
            <div className="font-illuminated text-3xl text-zinc-100 mt-1">
              The Worldview, <span className="italic text-gold">crystallizing</span>.
            </div>
          </div>
          <div className="terminal-text text-zinc-500 text-sm text-right">
            <div>
              <span className="text-gold">{visible.length}</span>
              <span className="text-zinc-600"> visible · {axioms.length} loaded</span>
            </div>
            {totalCount > axioms.length && (
              <div className="text-zinc-600 text-[11px]">{totalCount} total in db</div>
            )}
          </div>
        </div>

        {hasMore && (
          <div className="mb-3">
            <Button
              data-testid="axiom-load-older"
              onClick={onLoadOlder}
              disabled={loadingOlder}
              variant="outline"
              size="sm"
              className="w-full border-white/10 hover:border-gold/40 hover:text-gold text-zinc-400 h-8 terminal-text text-[11px]"
            >
              {loadingOlder ? "loading older axioms…" : `↑ load older axioms (${totalCount - axioms.length} more)`}
            </Button>
          </div>
        )}

        {/* Search + view toggle */}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600" />
            <Input
              data-testid="axiom-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="search axiom statements, categories, chapters…"
              className="pl-9 h-9 bg-black/40 border-white/10 focus:border-gold/60 font-illuminated text-[14px]"
            />
          </div>
          <div className="flex items-center gap-1 terminal-text text-[10px] uppercase tracking-wider text-zinc-600">
            <span>view:</span>
            <button
              data-testid="axiom-view-detailed"
              onClick={() => setView("detailed")}
              className={`px-2 py-1 rounded border flex items-center gap-1 ${view === "detailed" ? "border-gold/40 text-gold" : "border-white/10 hover:border-white/30 text-zinc-500"}`}
            >
              <LayoutGrid className="w-3 h-3" /> detailed
            </button>
            <button
              data-testid="axiom-view-compact"
              onClick={() => setView("compact")}
              className={`px-2 py-1 rounded border flex items-center gap-1 ${view === "compact" ? "border-gold/40 text-gold" : "border-white/10 hover:border-white/30 text-zinc-500"}`}
            >
              <List className="w-3 h-3" /> compact
            </button>
          </div>
        </div>

        {/* Category chips */}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          {CAT_ORDER.map((c) => {
            const active = activeCats.has(c);
            return (
              <button
                key={c}
                data-testid={`axiom-cat-${c}`}
                onClick={() => toggleCat(c)}
                className={`terminal-text text-[10px] uppercase tracking-wider px-2 py-1 rounded border transition-colors ${
                  active
                    ? `${CATEGORY_COLORS[c]} border-current`
                    : "border-white/10 text-zinc-600 hover:border-white/30"
                }`}
              >
                {c} <span className="opacity-60">{counts[c] || 0}</span>
              </button>
            );
          })}
          <button
            data-testid="axiom-cat-all"
            onClick={() => setActiveCats(new Set(CAT_ORDER))}
            className="terminal-text text-[10px] uppercase tracking-wider text-zinc-500 hover:text-gold px-1"
          >
            all
          </button>
          <button
            data-testid="axiom-cat-none"
            onClick={() => setActiveCats(new Set())}
            className="terminal-text text-[10px] uppercase tracking-wider text-zinc-500 hover:text-gold px-1"
          >
            none
          </button>
        </div>

        {/* Group / Sort / Confidence */}
        <div className="flex flex-wrap items-center gap-3 mb-4 pb-3 border-b border-white/5">
          <div className="flex items-center gap-1 terminal-text text-[10px] uppercase tracking-wider text-zinc-600">
            <span>group:</span>
            {["category", "chapter", "confidence"].map((g) => (
              <button
                key={g}
                data-testid={`axiom-group-${g}`}
                onClick={() => setGroupBy(g)}
                className={`px-2 py-1 rounded border ${groupBy === g ? "border-gold/40 text-gold" : "border-white/10 hover:border-white/30 text-zinc-500"}`}
              >
                {g}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 terminal-text text-[10px] uppercase tracking-wider text-zinc-600">
            <span>sort:</span>
            {[
              ["chapter", "chapter ↑"],
              ["confidence", "confidence ↓"],
            ].map(([k, label]) => (
              <button
                key={k}
                data-testid={`axiom-sort-${k}`}
                onClick={() => setSortBy(k)}
                className={`px-2 py-1 rounded border ${sortBy === k ? "border-gold/40 text-gold" : "border-white/10 hover:border-white/30 text-zinc-500"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 flex-1 min-w-[180px] max-w-[300px]">
            <span className="terminal-text text-[10px] uppercase tracking-wider text-zinc-600 whitespace-nowrap">
              min conf
            </span>
            <Slider
              data-testid="axiom-min-conf"
              value={[minConf]}
              onValueChange={(v) => setMinConf(v[0])}
              min={0}
              max={1}
              step={0.05}
              className="flex-1"
            />
            <span className="terminal-text text-[11px] text-gold w-8 text-right">{minConf.toFixed(2)}</span>
          </div>
          <div className="flex-1" />
          <button
            data-testid="axiom-expand-all"
            onClick={() => toggleAll("expand")}
            className="terminal-text text-[10px] uppercase text-zinc-500 hover:text-gold px-1"
          >
            expand all
          </button>
          <button
            data-testid="axiom-collapse-all"
            onClick={() => toggleAll("collapse")}
            className="terminal-text text-[10px] uppercase text-zinc-500 hover:text-gold px-1"
          >
            collapse all
          </button>
        </div>

        {/* Body */}
        {axioms.length === 0 ? (
          <div className="text-center py-20 font-illuminated italic text-zinc-600 text-2xl">
            The slate is empty. Begin processing the first chapter.
          </div>
        ) : visible.length === 0 ? (
          <div className="text-center py-12 font-illuminated italic text-zinc-700 text-lg">
            No axioms match the current filters.
          </div>
        ) : (
          <div className="space-y-4">
            {groups.map((g) => {
              const isCollapsed = collapsed[g.key] === true || (collapsed.__all__ && collapsed[g.key] !== false);
              return (
                <section key={g.key} data-testid={`axiom-group-section-${g.key}`}>
                  <button
                    data-testid={`axiom-group-toggle-${g.key}`}
                    onClick={() => setCollapsed((c) => ({ ...c, [g.key]: !isCollapsed, __all__: false }))}
                    className="w-full flex items-center gap-2 text-left mb-2 group"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-gold" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-gold" />
                    )}
                    <span className="font-illuminated italic text-gold-soft text-lg capitalize">
                      {g.label}
                    </span>
                    <span className="terminal-text text-zinc-600 text-[11px]">· {g.items.length}</span>
                    <div className="flex-1 h-px bg-gradient-to-r from-gold/30 to-transparent ml-2" />
                  </button>

                  {!isCollapsed && (() => {
                    const showAll = !!expanded[g.key];
                    const items = showAll ? g.items : g.items.slice(0, PER_GROUP_CAP);
                    const hidden = g.items.length - items.length;
                    return (
                      <>
                        {view === "detailed" ? (
                          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                            {items.map((a) => (<AxiomCard key={a.id} a={a} />))}
                          </div>
                        ) : (
                          <ul className="hairline rounded-md bg-black/20 divide-y divide-white/5">
                            {items.map((a) => (<AxiomRow key={a.id} a={a} />))}
                          </ul>
                        )}
                        {hidden > 0 && (
                          <button
                            data-testid={`axiom-show-more-${g.key}`}
                            onClick={() => setExpanded((e) => ({ ...e, [g.key]: true }))}
                            className="mt-2 w-full text-center terminal-text text-[10px] uppercase tracking-wider text-zinc-500 hover:text-gold py-1.5 border border-dashed border-white/10 hover:border-gold/40 rounded"
                          >
                            show {hidden} more in this group
                          </button>
                        )}
                        {showAll && g.items.length > PER_GROUP_CAP && (
                          <button
                            data-testid={`axiom-show-less-${g.key}`}
                            onClick={() => setExpanded((e) => ({ ...e, [g.key]: false }))}
                            className="mt-2 w-full text-center terminal-text text-[10px] uppercase tracking-wider text-zinc-500 hover:text-gold py-1.5 border border-dashed border-white/10 hover:border-gold/40 rounded"
                          >
                            collapse to first {PER_GROUP_CAP}
                          </button>
                        )}
                      </>
                    );
                  })()}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
