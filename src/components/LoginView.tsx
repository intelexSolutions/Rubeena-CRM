import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ShieldAlert, AlertTriangle } from "lucide-react";
import { User } from "../types";
import { loadGoogleScript, getGoogleId, GOOGLE_CLIENT_ID } from "../lib/google";

interface LoginViewProps {
  onLogin: (token: string, user: User) => void;
}

export default function LoginView({ onLogin }: LoginViewProps) {
  const buttonRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "verifying" | "error">("loading");
  const [error, setError] = useState<string>("");

  // Exchange the Google credential for our own session.
  const handleCredential = async (credential: string) => {
    setStatus("verifying");
    setError("");
    try {
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign-in failed.");
      onLogin(data.token, data.user as User);
    } catch (err: any) {
      setError(err.message || "Sign-in failed.");
      setStatus("error");
    }
  };

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) {
      setStatus("error");
      setError("Google Sign-In is not configured yet (missing VITE_GOOGLE_CLIENT_ID).");
      return;
    }
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        if (cancelled) return;
        const gid = getGoogleId();
        if (!gid || !buttonRef.current) throw new Error("Google Sign-In unavailable.");
        gid.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (res) => handleCredential(res.credential),
        });
        gid.renderButton(buttonRef.current, {
          theme: "outline",
          size: "large",
          shape: "pill",
          text: "signin_with",
          width: 280,
        });
        setStatus("ready");
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus("error");
        setError(err.message || "Could not load Google Sign-In.");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div id="view-login" className="min-h-screen w-full flex flex-col items-center justify-center bg-surface px-5">
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="w-full max-w-sm flex flex-col items-center"
      >
        <div className="text-center mb-10">
          <motion.h1
            initial={{ scale: 0.95 }}
            animate={{ scale: 1 }}
            className="text-4xl font-extrabold tracking-tight text-primary mb-2"
          >
            Rubeena Enterprises
          </motion.h1>
          <p className="text-sm font-medium text-on-surface-variant">I remember your articles</p>
        </div>

        <div className="w-full bg-white p-6 rounded-[2rem] border border-outline-variant/60 shadow-xs mb-6 flex flex-col items-center gap-4 min-h-[120px] justify-center">
          {status === "loading" && (
            <div className="flex items-center gap-3 text-on-surface-variant">
              <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <span className="text-sm font-semibold">Loading sign-in…</span>
            </div>
          )}

          {status === "verifying" && (
            <div className="flex items-center gap-3 text-primary">
              <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <span className="text-sm font-semibold">Verifying your account…</span>
            </div>
          )}

          {/* The Google button renders into this element. */}
          <div ref={buttonRef} className={status === "ready" ? "flex justify-center" : "hidden"} />

          {status === "error" && (
            <div className="flex flex-col items-center text-center gap-2">
              <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
                {error.includes("not authorized") || error.includes("administrator") ? (
                  <ShieldAlert size={20} />
                ) : (
                  <AlertTriangle size={20} />
                )}
              </div>
              <p className="text-xs font-semibold text-rose-600 leading-relaxed px-2">{error}</p>
              {GOOGLE_CLIENT_ID && (
                <button
                  onClick={() => window.location.reload()}
                  className="mt-1 text-xs font-bold text-primary underline underline-offset-2 cursor-pointer"
                >
                  Try again
                </button>
              )}
            </div>
          )}
        </div>

        <p className="text-xs text-outline font-medium text-center px-4">
          Access is limited to approved Google accounts. Contact an administrator if you need access.
        </p>
      </motion.div>
    </div>
  );
}
