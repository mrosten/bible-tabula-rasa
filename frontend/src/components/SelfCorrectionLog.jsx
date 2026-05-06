import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Search } from "lucide-react";
import { Input } from "./ui/input";
import { Button } from "./ui/button";

const KIND_META = {
  confirmation: { label: "Confirmations", color: "text-emerald-400", marker: "+", short: "CONFIRM" },
  contradiction: { label: "Contradictions", color: "text-rose-400", marker: "⚠", short: "CONTRADICT" },
  summary: { label: "Summaries", color: "text-gold-soft", marker: "∮", short: "SUMMARY" },
};

const PER_GROUP_CAP_DESKTOP = 50;
const PER_GROUP_CAP_MOBILE = 12;

const LogEntry = React.memo(function LogEntry({ e, showChapter }) {
  return (
    <div className="leading-relaxed">
      {showChapter && <span className="text-zinc-700 mr-1">[{e.chapter_ref}]</span>}
      {e.kind === "confirmation" && (
        <><span className="text-emerald-400">+ CONFIRM</span> <span className="text-zinc-300">"{e.axiom}"</span> <span className="text-zinc-600">→ {e.evidence}</span></>
      )}
      {e.kind === "contradiction" && (
        <><span className="text-rose-400">⚠ CONTRADICT</span> <span className="text-zinc-300">"{e.axiom}"</span> <span className="text-zinc-500">→ revised: {e.revision}</span> <span className="text-zinc-600">({e.evidence})</span></>
      )}
      {e.kind === "summary" && (
        <><span className="text-gold-soft">∮ SUMMARY</span> <span className="text-zinc-400 italic font-serif text-sm">{e.text}</span></>
      )}
    </div>
  );
});

export function SelfCorrectionLog({ entries, totalCount = 0, hasMore = false, onLoadOlder, loadingOlder = false, isMobile = false }) {
  const PER_GROUP_CAP = isMobile ? PER_GROUP_CAP_MOBILE : PER_GROUP_CAP_DESKTOP;
  const scrollRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const [groupBy, setGroupBy] = useState("chapter");
  const [filters, setFilters] = useState({ confirmation: true, contradiction: true, summary: true });
  const [collapsed, setCollapsed] = useState(() => (isMobile ? { __all__: true } : {}));
  const [expanded, setExpanded] = useState({});
  const [search, setSearch] = useState("");

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (filters[e.kind] === false) return false;
      if (!q) return true;
      const blob = [e.axiom, e.evidence, e.revision, e.text, e.chapter_ref].filter(Boolean).join(" ").toLowerCase();
      return blob.includes(q);
    });
  }, [entries, filters, search]);

  const groups = useMemo(() => {
    const map = new Map();
    if (groupBy === "chapter") {
      for (const e of visible) {
        const k = `${e.chapter_index}::${e.chapter_ref}`;
        if (!map.has(k)) map.set(k, { key: k, label: e.chapter_ref, idx: e.chapter_index, items: [] });
        map.get(k).items.push(e);
      }
      return Array.from(map.values()).sort((a, b) => a.idx - b.idx);
    }
    for (const e of visible) {
      if (!map.has(e.kind)) map.set(e.kind, { key: e.kind, label: KIND_META[e.kind]?.label || e.kind, idx: 0, items: [] });
      map.get(e.kind).items.push(e);
    }
    return Array.from(map.values());
  }, [visible, groupBy]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  };

  useEffect(() => {
    if (scrollRef.current && stickToBottomRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [entries.length]);

  const toggleAll = (action) => {
    if (action === "expand") setCollapsed({});
    else {
      setCollapsed({ __all__: true });
    }
  };

  const counts = useMemo(() => {
    const c = { confirmation: 0, contradiction: 0, summary: 0 };
    for (const e of entries) c[e.kind] = (c[e.kind] || 0) + 1;
    return c;
  }, [entries]);

  return (
    <div className="panel rounded-lg p-5 h-full flex flex-col" data-testid="correction-log">
      <div className="flex items-center justify-between mb-3">
        <div>
          <div className="terminal-text text-zinc-500 uppercase tracking-[0.2em] text-[10px]">
            self_correction_log
          </div>
          <div className="font-illuminated text-xl text-zinc-100">Confirmations &amp; Contradictions</div>
        </div>
        <div className="terminal-text text-zinc-600 text-[11px] text-right">
          <div>{visible.length} / {entries.length} loaded</div>
          {totalCount > entries.length && (
            <div className="text-zinc-700">{totalCount} total in db</div>
          )}
        </div>
      </div>

      {hasMore && (
        <div className="mb-3">
          <Button
            data-testid="log-load-older"
            onClick={onLoadOlder}
            disabled={loadingOlder}
            variant="outline"
            size="sm"
            className="w-full border-white/10 hover:border-gold/40 hover:text-gold text-zinc-400 h-8 terminal-text text-[11px]"
          >
            {loadingOlder ? "loading older events…" : `↑ load older events (${totalCount - entries.length} more)`}
          </Button>
        </div>
      )}

      {/* Search */}
      <div className="relative mb-3">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600" />
        <Input
          data-testid="log-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="search axiom text, evidence, chapter…"
          className="pl-9 h-9 bg-black/40 border-white/10 focus:border-gold/60 terminal-text text-[12px]"
        />
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        {Object.keys(KIND_META).map((k) => {
          const active = filters[k];
          const meta = KIND_META[k];
          return (
            <button
              key={k}
              data-testid={`log-filter-${k}`}
              onClick={() => setFilters((f) => ({ ...f, [k]: !f[k] }))}
              className={`terminal-text text-[10px] uppercase tracking-wider px-2 py-1 rounded border transition-colors ${
                active ? "border-gold/40 bg-gold/10 text-gold" : "border-white/10 text-zinc-600 hover:border-white/30"
              }`}
            >
              <span className={`mr-1 ${meta.color}`}>{meta.marker}</span>
              {meta.short} <span className="opacity-60">{counts[k] || 0}</span>
            </button>
          );
        })}
        <div className="flex-1" />
        <div className="flex items-center gap-1 terminal-text text-[10px] uppercase tracking-wider text-zinc-600">
          <span>group:</span>
          <button
            data-testid="log-group-chapter"
            onClick={() => setGroupBy("chapter")}
            className={`px-2 py-1 rounded border ${groupBy === "chapter" ? "border-gold/40 text-gold" : "border-white/10 hover:border-white/30 text-zinc-500"}`}
          >chapter</button>
          <button
            data-testid="log-group-kind"
            onClick={() => setGroupBy("kind")}
            className={`px-2 py-1 rounded border ${groupBy === "kind" ? "border-gold/40 text-gold" : "border-white/10 hover:border-white/30 text-zinc-500"}`}
          >kind</button>
        </div>
        <button data-testid="log-expand-all" onClick={() => toggleAll("expand")} className="terminal-text text-[10px] uppercase text-zinc-500 hover:text-gold px-1">expand all</button>
        <button data-testid="log-collapse-all" onClick={() => toggleAll("collapse")} className="terminal-text text-[10px] uppercase text-zinc-500 hover:text-gold px-1">collapse all</button>
      </div>

      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="flex-1 min-h-[280px] max-h-[560px] overflow-y-auto thin-scroll bg-black/40 hairline rounded-md p-3 terminal-text"
      >
        {groups.length === 0 ? (
          <div className="text-zinc-700 italic">// no events match current filters</div>
        ) : (
          groups.map((g) => {
            const isCollapsed = collapsed[g.key] === true || (collapsed.__all__ && collapsed[g.key] !== false);
            return (
              <div key={g.key} className="mb-2">
                <button
                  data-testid={`log-group-toggle-${g.key}`}
                  onClick={() => setCollapsed((c) => ({ ...c, [g.key]: !isCollapsed, __all__: false }))}
                  className="w-full flex items-center gap-2 text-left py-1 px-1 rounded hover:bg-white/5 transition-colors sticky top-0 bg-black/80 backdrop-blur-sm z-10"
                >
                  {isCollapsed ? <ChevronRight className="w-3.5 h-3.5 text-zinc-500" /> : <ChevronDown className="w-3.5 h-3.5 text-gold" />}
                  <span className="font-illuminated text-[14px] text-zinc-200 italic">{g.label}</span>
                  <span className="terminal-text text-zinc-600 text-[10px]">· {g.items.length}</span>
                </button>
                {!isCollapsed && (() => {
                  const showAll = !!expanded[g.key];
                  const items = showAll ? g.items : g.items.slice(0, PER_GROUP_CAP);
                  const hidden = g.items.length - items.length;
                  return (
                    <div className="pl-5 border-l border-white/5 ml-1 mt-1 space-y-1.5">
                      {items.map((e) => (
                        <LogEntry key={e.id} e={e} showChapter={groupBy === "kind"} />
                      ))}
                      {hidden > 0 && (
                        <button
                          data-testid={`log-show-more-${g.key}`}
                          onClick={() => setExpanded((x) => ({ ...x, [g.key]: true }))}
                          className="w-full text-center text-zinc-500 hover:text-gold py-1 border border-dashed border-white/10 hover:border-gold/40 rounded text-[10px] uppercase"
                        >
                          show {hidden} more in this group
                        </button>
                      )}
                      {showAll && g.items.length > PER_GROUP_CAP && (
                        <button
                          data-testid={`log-show-less-${g.key}`}
                          onClick={() => setExpanded((x) => ({ ...x, [g.key]: false }))}
                          className="w-full text-center text-zinc-500 hover:text-gold py-1 border border-dashed border-white/10 hover:border-gold/40 rounded text-[10px] uppercase"
                        >
                          collapse to first {PER_GROUP_CAP}
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
