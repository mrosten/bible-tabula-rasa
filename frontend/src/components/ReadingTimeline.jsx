import React, { useMemo } from "react";

export function ReadingTimeline({ books, chaptersProcessed, lastChapterRef }) {
  // Compute current cursor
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
