import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

export function ReadingTimeline({ books, chaptersProcessed, lastChapterRef, isMobile = false }) {
  const sections = useMemo(() => {
    const map = new Map();
    let absIdx = 0;
    for (const b of books) {
      if (!map.has(b.section)) map.set(b.section, []);
      map.get(b.section).push({ ...b, startIdx: absIdx });
      absIdx += b.chapters;
    }
    return Array.from(map.entries());
  }, [books]);

  // ---- Mobile: collapsed pill summary ----
  const [open, setOpen] = useState(false);
  if (isMobile) {
    const total = books.reduce((s, b) => s + b.chapters, 0) || 1;
    const pct = Math.min(100, Math.round((chaptersProcessed / total) * 100));
    return (
      <div className="panel rounded-md p-3" data-testid="reading-spine-mobile">
        <button
          data-testid="reading-spine-toggle"
          onClick={() => setOpen((o) => !o)}
          className="w-full flex items-center gap-3 text-left"
        >
          {open ? (
            <ChevronDown className="w-3.5 h-3.5 text-gold shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <div className="terminal-text text-zinc-500 uppercase tracking-widest text-[9px]">
              reading spine
            </div>
            <div className="font-illuminated text-gold-soft italic text-[15px] truncate">
              {lastChapterRef || "— not started"}
            </div>
          </div>
          <div className="terminal-text text-[10px] text-zinc-400 text-right">
            <div className="text-gold">{chaptersProcessed}/{total}</div>
            <div className="text-zinc-600">{pct}%</div>
          </div>
        </button>
        <div className="mt-2 h-0.5 bg-zinc-900 rounded">
          <div className="h-full bg-gold rounded" style={{ width: `${pct}%` }} />
        </div>
        {open && (
          <div className="mt-3 max-h-[40vh] overflow-y-auto thin-scroll pr-1">
            {sections.map(([section, bks]) => (
              <div key={section} className="mb-2">
                <div className="text-gold-soft font-illuminated italic text-[12px] border-l border-gold/40 pl-2 mb-1">
                  {section}
                </div>
                <ul className="space-y-0.5">
                  {bks.map((b) => {
                    const start = b.startIdx;
                    const end = start + b.chapters;
                    const isDone = chaptersProcessed >= end;
                    const isActive = chaptersProcessed > start && chaptersProcessed < end;
                    return (
                      <li
                        key={b.name}
                        data-testid={`book-${b.name.replace(/\s+/g, '-')}`}
                        className="flex items-center gap-2 text-[11px]"
                      >
                        <span className={`flex-1 truncate ${isDone ? 'text-zinc-300' : isActive ? 'text-gold' : 'text-zinc-600'}`}>
                          {b.name}
                        </span>
                        <span className="terminal-text text-zinc-700 text-[9px]">{b.chapters}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ---- Desktop: full vertical spine ----
  return (
    <aside className="panel rounded-lg p-5 sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto thin-scroll">
      <div className="terminal-text text-zinc-500 uppercase tracking-[0.2em] text-[10px] mb-3">
        reading_spine
      </div>
      <div className="space-y-5">
        {sections.map(([section, bks]) => (
          <div key={section}>
            <div className="text-gold-soft font-illuminated italic text-sm border-l border-gold/40 pl-2 mb-2">
              {section}
            </div>
            <ul className="space-y-1">
              {bks.map((b) => {
                const start = b.startIdx;
                const end = start + b.chapters;
                const isDone = chaptersProcessed >= end;
                const isActive = chaptersProcessed > start && chaptersProcessed < end;
                const localProgress = isActive ? (chaptersProcessed - start) / b.chapters : isDone ? 1 : 0;
                return (
                  <li
                    key={b.name}
                    data-testid={`book-${b.name.replace(/\s+/g, '-')}`}
                    className="flex items-center gap-2 text-[13px]"
                  >
                    <div className="w-1 h-3 relative">
                      <div className="absolute inset-0 bg-zinc-800" />
                      <div
                        className={`absolute bottom-0 left-0 right-0 ${isActive ? 'bg-gold animate-flicker' : 'bg-gold/70'}`}
                        style={{ height: `${localProgress * 100}%` }}
                      />
                    </div>
                    <span className={`flex-1 truncate ${isDone ? 'text-zinc-300' : isActive ? 'text-gold' : 'text-zinc-600'}`}>
                      {b.name}
                    </span>
                    <span className="terminal-text text-zinc-700 text-[10px]">{b.chapters}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {lastChapterRef && (
        <div className="mt-6 pt-4 border-t border-white/5">
          <div className="terminal-text text-zinc-500 uppercase tracking-widest text-[10px]">last read</div>
          <div className="font-illuminated text-gold text-lg italic">{lastChapterRef}</div>
        </div>
      )}
    </aside>
  );
}
