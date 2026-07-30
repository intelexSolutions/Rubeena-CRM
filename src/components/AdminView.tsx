import { useEffect, useState, type FormEvent } from "react";
import { motion } from "motion/react";
import { ArrowLeft, ShieldCheck, UserPlus, Trash2, Crown, Wrench, Pencil, Check, Loader2 } from "lucide-react";
import { AllowedUser, ViewName } from "../types";
import { authedFetch } from "../lib/session";

interface AdminViewProps {
  currentEmail: string;
  onNavigate: (view: ViewName) => void;
}

export default function AdminView({ currentEmail, onNavigate }: AdminViewProps) {
  const [users, setUsers] = useState<AllowedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [newEmail, setNewEmail] = useState("");
  const [newIsAdmin, setNewIsAdmin] = useState(false);
  const [newIsMaintainer, setNewIsMaintainer] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removingEmail, setRemovingEmail] = useState<string | null>(null);

  // In-place role editing for an existing user.
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [editIsAdmin, setEditIsAdmin] = useState(false);
  const [editIsMaintainer, setEditIsMaintainer] = useState(false);
  const [savingEmail, setSavingEmail] = useState<string | null>(null);

  const openEditor = (u: AllowedUser) => {
    if (editingEmail === u.email) {
      setEditingEmail(null);
      return;
    }
    setError("");
    setEditingEmail(u.email);
    setEditIsAdmin(u.isAdmin);
    setEditIsMaintainer(u.isMaintainer);
  };

  const saveRoles = async (email: string) => {
    setSavingEmail(email);
    setError("");
    try {
      const res = await authedFetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, isAdmin: editIsAdmin, isMaintainer: editIsMaintainer }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update roles.");
      setEditingEmail(null);
      await load();
    } catch (err: any) {
      setError(err.message || "Could not update roles.");
    } finally {
      setSavingEmail(null);
    }
  };

  const load = async () => {
    setError("");
    try {
      const res = await authedFetch("/api/admin/users");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load users.");
      setUsers(data as AllowedUser[]);
    } catch (err: any) {
      setError(err.message || "Failed to load users.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim() || adding) return;
    setAdding(true);
    setError("");
    try {
      const res = await authedFetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: newEmail.trim(), isAdmin: newIsAdmin, isMaintainer: newIsMaintainer }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not add user.");
      setNewEmail("");
      setNewIsAdmin(false);
      setNewIsMaintainer(false);
      await load();
    } catch (err: any) {
      setError(err.message || "Could not add user.");
    } finally {
      setAdding(false);
    }
  };

  const removeUser = async (email: string) => {
    setRemovingEmail(email);
    setError("");
    try {
      const res = await authedFetch(`/api/admin/users?email=${encodeURIComponent(email)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not remove user.");
      await load();
    } catch (err: any) {
      setError(err.message || "Could not remove user.");
    } finally {
      setRemovingEmail(null);
    }
  };

  return (
    <div id="view-admin" className="flex-grow flex flex-col pb-28 w-full max-w-xl mx-auto">
      <header className="sticky top-0 z-40 bg-surface/90 backdrop-blur-md w-full border-b border-outline-variant/10">
        <div className="flex items-center gap-3 px-4 h-16">
          <button
            onClick={() => onNavigate("home")}
            className="w-10 h-10 rounded-xl flex items-center justify-center bg-white border border-outline-variant/60 hover:bg-surface-container-high active:scale-95 transition-all cursor-pointer text-on-surface"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="flex flex-col">
            <span className="text-[10px] font-bold tracking-[0.2em] text-on-surface-variant uppercase">Access Control</span>
            <h1 className="text-lg font-black tracking-tight text-on-surface flex items-center gap-1.5">
              <ShieldCheck size={18} className="text-primary" /> Admin Panel
            </h1>
          </div>
        </div>
      </header>

      <main className="p-4 space-y-6">
        {/* Add user */}
        <section className="bg-white rounded-2xl border border-outline-variant/60 shadow-xs p-5">
          <h2 className="text-sm font-black text-on-surface flex items-center gap-1.5 mb-1">
            <UserPlus size={16} className="text-primary" /> Grant access
          </h2>
          <p className="text-xs text-on-surface-variant mb-4">
            Add the Google email address of anyone allowed to sign in.
          </p>
          <form onSubmit={addUser} className="space-y-3">
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="person@gmail.com"
              className="w-full px-3.5 py-2.5 bg-surface-container-low border border-outline-variant/50 rounded-xl text-sm font-semibold focus:outline-none focus:ring-1 focus:ring-primary text-on-surface"
            />
            <label className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newIsAdmin}
                onChange={(e) => setNewIsAdmin(e.target.checked)}
                className="w-4 h-4 accent-primary cursor-pointer"
              />
              Make this person an admin (can manage access)
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newIsMaintainer}
                onChange={(e) => setNewIsMaintainer(e.target.checked)}
                className="w-4 h-4 accent-primary cursor-pointer"
              />
              Make this person a maintainer (can delete catalog items)
            </label>
            <button
              type="submit"
              disabled={!newEmail.trim() || adding}
              className="w-full py-2.5 bg-primary text-white rounded-xl font-bold text-xs uppercase tracking-wider hover:bg-primary-container transition-all cursor-pointer active:scale-95 disabled:opacity-40 flex items-center justify-center gap-1.5"
            >
              {adding ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />}
              {adding ? "Adding…" : "Add user"}
            </button>
          </form>
        </section>

        {error && (
          <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {/* User list */}
        <section>
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-outline mb-2 px-1">
            Authorized accounts ({users.length})
          </h2>
          {loading ? (
            <div className="flex items-center gap-2 text-on-surface-variant text-sm py-8 justify-center">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          ) : (
            <div className="space-y-2">
              {users.map((u) => {
                const isSelf = u.email === currentEmail.toLowerCase();
                return (
                  <motion.div
                    key={u.email}
                    layout
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white rounded-xl border border-outline-variant/60 overflow-hidden"
                  >
                    <div className="flex items-center gap-3 p-3">
                      {/* Tap the person to edit their roles */}
                      <button
                        onClick={() => openEditor(u)}
                        title="Edit roles"
                        className="flex items-center gap-3 min-w-0 flex-grow text-left cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 font-bold text-sm uppercase">
                          {u.email[0]}
                        </div>
                        <div className="min-w-0 flex-grow">
                          <p className="text-sm font-bold text-on-surface truncate flex items-center gap-1.5">
                            {u.email}
                            {isSelf && <span className="text-[10px] text-outline font-semibold">(you)</span>}
                          </p>
                          <p className="text-[10px] text-outline">
                            {u.isAdmin ? "Administrator" : u.isMaintainer ? "Maintainer" : "Member"}
                            {u.addedBy ? ` · added by ${u.addedBy}` : ""}
                          </p>
                        </div>
                      </button>
                      {u.isMaintainer && (
                        <Wrench size={14} className="text-emerald-600 flex-shrink-0" />
                      )}
                      {u.isAdmin && (
                        <Crown size={15} className="text-amber-500 flex-shrink-0" />
                      )}
                      <button
                        onClick={() => openEditor(u)}
                        title="Edit roles"
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer flex-shrink-0"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => removeUser(u.email)}
                        disabled={isSelf || removingEmail === u.email}
                        title={isSelf ? "You can't remove yourself" : "Remove access"}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed flex-shrink-0"
                      >
                        {removingEmail === u.email ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : (
                          <Trash2 size={15} />
                        )}
                      </button>
                    </div>

                    {/* Inline role editor */}
                    {editingEmail === u.email && (
                      <div className="border-t border-outline-variant/40 bg-surface-container-lowest px-3 py-3 space-y-2.5">
                        <label className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={editIsAdmin}
                            onChange={(e) => setEditIsAdmin(e.target.checked)}
                            className="w-4 h-4 accent-primary cursor-pointer"
                          />
                          Admin — can manage access
                        </label>
                        <label className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={editIsMaintainer}
                            onChange={(e) => setEditIsMaintainer(e.target.checked)}
                            className="w-4 h-4 accent-primary cursor-pointer"
                          />
                          Maintainer — can delete catalog items
                        </label>
                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={() => setEditingEmail(null)}
                            disabled={savingEmail === u.email}
                            className="flex-1 py-2 rounded-lg bg-surface-container text-on-surface font-bold text-xs uppercase tracking-wider hover:bg-surface-container-high cursor-pointer disabled:opacity-50"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => saveRoles(u.email)}
                            disabled={savingEmail === u.email}
                            className="flex-1 py-2 rounded-lg bg-primary text-white font-bold text-xs uppercase tracking-wider hover:bg-primary-container cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 disabled:opacity-60"
                          >
                            {savingEmail === u.email ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Check size={14} />
                            )}
                            Save
                          </button>
                        </div>
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
