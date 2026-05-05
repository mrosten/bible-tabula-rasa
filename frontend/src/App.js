import { useEffect, useState, useCallback } from "react";
import "@/App.css";
import { Toaster } from "@/components/ui/sonner";
import { AppHeader } from "@/components/AppHeader";
import { GenesisConsole } from "@/components/GenesisConsole";
import { SessionDashboard } from "@/components/SessionDashboard";
import { listSessions, deleteSession } from "@/lib/api";
import { toast } from "sonner";

function App() {
  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);

  const refreshSessions = useCallback(async () => {
    try {
      const s = await listSessions();
      setSessions(s);
      return s;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => { refreshSessions(); }, [refreshSessions]);

  const handleCreated = async (s) => {
    await refreshSessions();
    setActiveSession(s);
  };

  const handleDelete = async (id) => {
    try {
      await deleteSession(id);
      toast.success("Session erased");
      refreshSessions();
    } catch { toast.error("Failed to delete"); }
  };

  const handleSessionUpdate = (updated) => {
    setActiveSession(updated);
    setSessions((list) => list.map((x) => (x.id === updated.id ? updated : x)));
  };

  return (
    <div className="App min-h-screen text-zinc-100">
      <AppHeader session={activeSession} onBack={() => setActiveSession(null)} />
      {activeSession ? (
        <SessionDashboard
          sessionId={activeSession.id}
          onBack={() => { setActiveSession(null); refreshSessions(); }}
          onSessionUpdate={handleSessionUpdate}
        />
      ) : (
        <GenesisConsole
          existingSessions={sessions}
          onCreated={handleCreated}
          onSelect={(s) => setActiveSession(s)}
          onDelete={handleDelete}
        />
      )}
      <footer className="border-t border-white/5 mt-16">
        <div className="max-w-[1480px] mx-auto px-6 py-6 flex items-center justify-between terminal-text text-[11px] text-zinc-600">
          <div>
            tabula_rasa · zero-prior ontological induction · path-dependent worldview formation
          </div>
          <div className="italic font-serif">
            "The interpretation of the prophets is constrained by the state established in the pentateuch."
          </div>
        </div>
      </footer>
      <Toaster theme="dark" position="bottom-right" />
    </div>
  );
}

export default App;
