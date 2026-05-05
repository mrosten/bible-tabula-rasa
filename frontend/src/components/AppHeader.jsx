import React from "react";

export function AppHeader({ session, onBack }) {
  return (
    <header className="border-b border-white/5 sticky top-0 z-30 backdrop-blur-md bg-black/60">
      <div className="max-w-[1480px] mx-auto px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            data-testid="header-logo-btn"
            onClick={onBack}
            className="flex items-center gap-3 group"
          >
            <div className="relative w-10 h-10 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border border-gold/40 group-hover:border-gold/80 transition-colors" />
              <div className="absolute inset-1.5 rounded-full bg-gradient-to-br from-gold/30 to-transparent" />
              <span className="font-illuminated text-gold text-xl italic relative">α</span>
            </div>
            <div className="text-left">
              <div className="font-illuminated text-2xl text-zinc-100 leading-tight tracking-tight">
                Tabula <span className="italic text-gold">Rasa</span>
              </div>
              <div className="terminal-text text-zinc-500 -mt-1">path-dependent ontological induction</div>
            </div>
          </button>
        </div>
        {session && (
          <div className="flex items-center gap-6">
            <div className="terminal-text text-zinc-400">
              <span className="text-zinc-600">session:</span>{" "}
              <span className="text-gold">{session.name}</span>
            </div>
            <div className="terminal-text text-zinc-400">
              <span className="text-zinc-600">model:</span>{" "}
              <span className="text-zinc-200">{session.model}</span>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
