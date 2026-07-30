import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { User, CardItem, ViewName } from "./types";
import { getStoredUser, getToken, saveSession, clearSession, authedFetch } from "./lib/session";
import { useBackButton } from "./lib/useBackButton";
import Header from "./components/Header";
import Navbar from "./components/Navbar";
import LoginView from "./components/LoginView";
import HomeView from "./components/HomeView";
import SearchView from "./components/SearchView";
import UploadView from "./components/UploadView";
import GalleryView from "./components/GalleryView";
import AdminView from "./components/AdminView";

export default function App() {
  // 1. Authentication state — restored from a stored session, then verified.
  const [user, setUser] = useState<User | null>(() => (getToken() ? getStoredUser() : null));

  // 2. Navigation view state
  const [currentView, setCurrentView] = useState<ViewName>(() =>
    getToken() && getStoredUser() ? "home" : "login"
  );

  // 3. Collection state — loaded from the database.
  const [cards, setCards] = useState<CardItem[]>([]);
  // Have the cards finished their first load? Used to avoid flashing a "0"
  // asset count on the home screen before the fetch resolves.
  const [cardsLoaded, setCardsLoaded] = useState(false);

  // Validate the stored session against the server on load.
  useEffect(() => {
    if (!getToken()) return;
    (async () => {
      try {
        const res = await authedFetch("/api/auth/me");
        if (!res.ok) throw new Error("Session invalid");
        const { user: fresh } = await res.json();
        setUser(fresh);
        saveSession(getToken()!, fresh);
      } catch {
        // Token expired or revoked — force re-login.
        clearSession();
        setUser(null);
        setCurrentView("login");
      }
    })();
  }, []);

  // Load user-uploaded cards from the Hostinger database.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/cards");
        if (!res.ok) throw new Error(`Failed to load cards (${res.status})`);
        const dbCards: CardItem[] = await res.json();
        if (!cancelled) {
          setCards(dbCards);
          // Remember the count so the next load shows it instantly (no "0" flash).
          try { localStorage.setItem("rubeena_asset_count", String(dbCards.length)); } catch {}
        }
      } catch (err) {
        console.error("Could not load cards from database:", err);
      } finally {
        if (!cancelled) setCardsLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Deep link handler for sharing assets
  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(window.location.search);
    const assetId = params.get("asset");
    if (assetId && cards.some((c) => c.id === assetId)) {
      setCurrentView("search");
    }
  }, [user, cards]);

  const handleLogin = (token: string, newUser: User) => {
    saveSession(token, newUser);
    setUser(newUser);
    setCurrentView("home");
  };

  const handleLogout = () => {
    clearSession();
    setUser(null);
    setCurrentView("login");
  };

  const handleAddCard = (savedCard: CardItem) => {
    setCards((prev) => [...prev, savedCard]);
  };

  const handleDeleteCard = async (id: string) => {
    const res = await authedFetch(`/api/cards?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || "Delete failed");
    }
    setCards((prev) => prev.filter((c) => c.id !== id));
  };

  // Hardware/browser Back on any sub-view returns home instead of exiting.
  useBackButton(!!user && currentView !== "home" && currentView !== "login", () => {
    setCurrentView("home");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  const handleNavigate = (view: ViewName) => {
    if (!user && view !== "login") {
      setCurrentView("login");
    } else if (view === "admin" && !user?.isAdmin) {
      setCurrentView("home"); // guard: non-admins can't reach admin
    } else {
      setCurrentView(view);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const renderViewContent = () => {
    if (!user || currentView === "login") {
      return <LoginView onLogin={handleLogin} />;
    }
    switch (currentView) {
      case "home":
        return <HomeView user={user} cards={cards} cardsLoaded={cardsLoaded} onNavigate={handleNavigate} />;
      case "search":
        return <SearchView cards={cards} onNavigate={handleNavigate} />;
      case "upload":
        return <UploadView onAddCard={handleAddCard} onNavigate={handleNavigate} />;
      case "gallery":
        return <GalleryView cards={cards} onNavigate={handleNavigate} onDelete={handleDeleteCard} canDelete={!!user.isMaintainer || !!user.isAdmin} />;
      case "admin":
        return user.isAdmin ? (
          <AdminView currentEmail={user.email || ""} onNavigate={handleNavigate} />
        ) : (
          <HomeView user={user} cards={cards} cardsLoaded={cardsLoaded} onNavigate={handleNavigate} />
        );
      default:
        return <HomeView user={user} cards={cards} cardsLoaded={cardsLoaded} onNavigate={handleNavigate} />;
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col bg-surface text-on-surface select-none overflow-x-hidden pb-1">
      {user && currentView !== "login" && (
        <Header user={user} onLogout={handleLogout} onNavigate={handleNavigate} />
      )}

      <div className="flex-grow flex flex-col w-full">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentView}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.22, ease: "easeInOut" }}
            className="flex-grow flex flex-col w-full"
          >
            {renderViewContent()}
          </motion.div>
        </AnimatePresence>
      </div>

      {user && currentView !== "login" && (
        <Navbar currentView={currentView} onNavigate={handleNavigate} />
      )}
    </div>
  );
}
