import React, { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { fetchModels, createSession } from "../lib/api";
import { toast } from "sonner";

export function GenesisConsole({ onCreated, existingSessions, onSelect, onDelete }) {
  const [models, setModels] = useState([]);
  const [name, setName] = useState("");
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchModels().then(m => { setModels(m); setModel(m[0]?.id || ""); }).catch(() => {});
  }, []);

  const submit = async () => {
    if (!name.trim() || !model) return;
    setBusy(true);
    try {
      const s = await createSession(name.trim(), model);
      toast.success("Agent instantiated. Deep Reset complete.");
      onCreated(s);
    } catch (e) {
      toast.error("Failed to instantiate agent");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-[1480px] mx-auto px-6 py-12">
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        {/* Genesis Console */}
        <div className="lg:col-span-3">
          <div className="terminal-text text-zinc-500 mb-3">// 00 :: GENESIS_CONSOLE</div>
          <h1 className="font-illuminated text-5xl md:text-6xl text-zinc-100 leading-[1.05] tracking-tight">
            Instantiate a <span className="italic text-gold">tabula rasa</span>.
            <br />
            Watch a worldview <span className="italic text-zinc-300">crystallize</span> from the very first verse.
          </h1>
          <p className="mt-6 text-zinc-400 max-w-2xl text-base leading-relaxed">
            A "baby" agent — stripped of theological, historical, and cultural priors — reads the canon
            chapter by chapter. After each chapter it emits an Internal Axiom Map; you observe the
            path-dependent formation of an isolated consciousness.
          </p>

          <div className="divider-illuminated my-10" />

          <div className="panel-elevated rounded-lg p-8 glow-gold animate-fade-in-up">
            <div className="flex items-center gap-2 mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-gold animate-flicker" />
              <span className="terminal-text text-gold-soft uppercase tracking-[0.2em] text-[11px]">
                deep reset · ready
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <Label htmlFor="agent-name" className="text-zinc-400 terminal-text uppercase tracking-widest text-[10px]">
                  Agent designation
                </Label>
                <Input
                  id="agent-name"
                  data-testid="agent-name-input"
                  placeholder="e.g. Adam-7, Pre-Logos, Witness-α"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-2 bg-black/40 border-white/10 focus:border-gold/60 font-illuminated text-lg h-12"
                />
              </div>
              <div>
                <Label className="text-zinc-400 terminal-text uppercase tracking-widest text-[10px]">
                  Cognitive substrate
                </Label>
                <Select value={model} onValueChange={setModel}>
                  <SelectTrigger
                    data-testid="model-select"
                    className="mt-2 bg-black/40 border-white/10 focus:border-gold/60 h-12 font-mono text-sm"
                  >
                    <SelectValue placeholder="Select model" />
                  </SelectTrigger>
                  <SelectContent className="bg-zinc-950 border-white/10">
                    {models.map((m) => (
                      <SelectItem key={m.id} value={m.id} data-testid={`model-option-${m.id}`}>
                        <div className="flex flex-col">
                          <span className="text-zinc-100">{m.label}</span>
                          <span className="terminal-text text-zinc-500 text-[10px]">{m.id}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="mt-8 flex items-center justify-between">
              <div className="terminal-text text-zinc-500 text-[11px] max-w-md">
                The agent will be forbidden from invoking external context. Only basic syntax & grammar
                are retained.
              </div>
              <Button
                data-testid="instantiate-agent-btn"
                onClick={submit}
                disabled={busy || !name.trim() || !model}
                className="bg-gold hover:bg-gold-400 text-black font-medium px-8 h-11 rounded-md transition-all hover:-translate-y-0.5"
              >
                {busy ? "Instantiating…" : "Begin Genesis →"}
              </Button>
            </div>
          </div>
        </div>

        {/* Existing sessions */}
        <div className="lg:col-span-2">
          <div className="terminal-text text-zinc-500 mb-3">// 01 :: ARCHIVED_CONSCIOUSNESSES</div>
          <div className="panel rounded-lg p-6 min-h-[420px]">
            {existingSessions.length === 0 ? (
              <div className="text-center py-16">
                <div className="font-illuminated text-zinc-600 italic text-2xl">No agents yet.</div>
                <div className="terminal-text text-zinc-700 mt-2">awaiting first genesis</div>
              </div>
            ) : (
              <ul className="space-y-3">
                {existingSessions.map((s) => (
                  <li
                    key={s.id}
                    data-testid={`session-item-${s.id}`}
                    className="group hairline rounded-md p-4 hover:border-gold/40 transition-all hover:-translate-y-0.5 cursor-pointer bg-black/30"
                    onClick={() => onSelect(s)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="font-illuminated text-xl text-zinc-100 truncate">{s.name}</div>
                        <div className="terminal-text text-zinc-500 mt-1 truncate">
                          {s.model} · {s.chapters_processed} chapters · last: {s.last_chapter_ref || "—"}
                        </div>
                      </div>
                      <button
                        data-testid={`delete-session-${s.id}`}
                        onClick={(e) => { e.stopPropagation(); onDelete(s.id); }}
                        className="terminal-text text-zinc-600 hover:text-red-400 text-[11px]"
                      >
                        delete
                      </button>
                    </div>
                    <div className="mt-3 h-1 rounded-full bg-zinc-900 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-gold/60 to-gold"
                        style={{ width: `${(s.chapters_processed / 1189) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="mt-4 terminal-text text-zinc-600 text-[11px] leading-relaxed">
            Each consciousness is path-dependent. The interpretation of later books is strictly
            constrained by the internal state established earlier.
          </div>
        </div>
      </div>
    </div>
  );
}
