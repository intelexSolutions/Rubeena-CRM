import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ArrowLeft, Trash2, Calendar, ImageOff, X, AlertTriangle, Share2, Download } from "lucide-react";
import { CardItem, ViewName } from "../types";

interface GalleryViewProps {
  cards: CardItem[];
  onNavigate: (view: ViewName) => void;
  onDelete: (id: string) => Promise<void>;
}

type DateFilter = "all" | "today" | "7d" | "30d";
type SortOrder = "newest" | "oldest";

const DATE_FILTERS: { id: DateFilter; label: string }[] = [
  { id: "all", label: "All time" },
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
];

export default function GalleryView({ cards, onNavigate, onDelete }: GalleryViewProps) {
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [activeCard, setActiveCard] = useState<CardItem | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CardItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const now = Date.now();
    const cutoff: Record<DateFilter, number> = {
      all: 0,
      today: now - 24 * 60 * 60 * 1000,
      "7d": now - 7 * 24 * 60 * 60 * 1000,
      "30d": now - 30 * 24 * 60 * 60 * 1000,
    };
    const list = cards.filter((c) => new Date(c.createdAt).getTime() >= cutoff[dateFilter]);
    list.sort((a, b) => {
      const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return sortOrder === "newest" ? diff : -diff;
    });
    return list;
  }, [cards, dateFilter, sortOrder]);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeletingId(pendingDelete.id);
    try {
      await onDelete(pendingDelete.id);
      setPendingDelete(null);
      setActiveCard(null); // close the detail view too
    } finally {
      setDeletingId(null);
    }
  };

  const downloadBlob = (blob: Blob, name: string) => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  // Share the actual image file via the native share sheet.
  const handleShare = async (card: CardItem) => {
    if (sharingId) return;
    setSharingId(card.id);
    try {
      const res = await fetch(card.imageUrl);
      if (!res.ok) throw new Error("Could not load image");
      const blob = await res.blob();
      const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
      const file = new File([blob], `article-${card.articleNumber || "image"}.${ext}`, {
        type: blob.type || "image/jpeg",
      });
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: card.title || `Article ${card.articleNumber || ""}` });
          return;
        } catch (err: any) {
          if (err?.name === "AbortError") return;
        }
      }
      downloadBlob(blob, file.name);
    } catch (err) {
      console.error("Share failed:", err);
    } finally {
      setSharingId(null);
    }
  };

  const handleDownload = async (card: CardItem) => {
    if (downloadingId) return;
    setDownloadingId(card.id);
    try {
      const res = await fetch(card.imageUrl);
      const blob = await res.blob();
      downloadBlob(blob, `article-${card.articleNumber || "image"}.jpg`);
    } catch (err) {
      window.open(card.imageUrl, "_blank", "noopener,noreferrer");
    } finally {
      setTimeout(() => setDownloadingId(null), 800);
    }
  };

  return (
    <div id="view-gallery" className="flex-grow flex flex-col pb-28 w-full max-w-3xl mx-auto">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-surface/90 backdrop-blur-md w-full border-b border-outline-variant/10">
        <div className="flex items-center gap-3 px-4 h-16">
          <button
            onClick={() => onNavigate("home")}
            className="w-10 h-10 rounded-xl flex items-center justify-center bg-white border border-outline-variant/60 hover:bg-surface-container-high active:scale-95 transition-all cursor-pointer text-on-surface"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="flex flex-col">
            <span className="text-[10px] font-bold tracking-[0.2em] text-on-surface-variant uppercase">Full Catalog</span>
            <h1 className="text-lg font-black tracking-tight text-on-surface">View All ({filtered.length})</h1>
          </div>
        </div>
      </header>

      {/* Filters */}
      <div className="px-4 pt-4 pb-2 flex flex-col gap-3">
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {DATE_FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setDateFilter(f.id)}
              className={`flex-shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                dateFilter === f.id
                  ? "bg-primary text-white border-primary shadow-sm"
                  : "bg-white text-on-surface-variant border-outline-variant/60 hover:bg-slate-50"
              }`}
            >
              <Calendar size={13} />
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-outline uppercase tracking-wider">Sort</span>
          <div className="flex gap-1.5">
            {(["newest", "oldest"] as SortOrder[]).map((o) => (
              <button
                key={o}
                onClick={() => setSortOrder(o)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold capitalize transition-all cursor-pointer ${
                  sortOrder === o ? "bg-slate-900 text-white" : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
                }`}
              >
                {o}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Grid — tap any item to open it */}
      <main className="px-4 pt-2 flex-grow">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-20 text-on-surface-variant">
            <div className="w-14 h-14 rounded-2xl bg-surface-container flex items-center justify-center mb-4">
              <ImageOff size={26} className="text-outline" />
            </div>
            <p className="text-sm font-bold text-on-surface">Nothing here yet</p>
            <p className="text-xs mt-1 max-w-xs">No items match this date range. Try a wider range or upload a new article.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filtered.map((card) => (
              <motion.button
                key={card.id}
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                onClick={() => setActiveCard(card)}
                className="group relative bg-white rounded-2xl overflow-hidden border border-outline-variant/60 shadow-xs text-left cursor-pointer active:scale-95 transition-transform"
              >
                <div className="aspect-square w-full overflow-hidden bg-surface-container">
                  <img
                    src={card.imageUrl}
                    alt={card.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="p-2.5">
                  <p className="text-xs font-bold text-on-surface truncate">
                    {card.articleNumber ? `Article ${card.articleNumber}` : card.title}
                  </p>
                  <p className="text-[10px] text-outline mt-0.5">
                    {new Date(card.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  </p>
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </main>

      {/* Detail sheet — opens when a shoe is tapped */}
      <AnimatePresence>
        {activeCard && (
          <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-0 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setActiveCard(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 26, stiffness: 240 }}
              className="relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden z-10 flex flex-col max-h-[92vh]"
            >
              <button
                onClick={() => setActiveCard(null)}
                className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-black/50 text-white hover:bg-black/70 flex items-center justify-center cursor-pointer active:scale-95"
              >
                <X size={18} />
              </button>

              {/* Image — capped height so the footer buttons always fit */}
              <div className="w-full bg-black flex-shrink-0 flex items-center justify-center">
                <img
                  src={activeCard.imageUrl}
                  alt={activeCard.title}
                  className="w-full max-h-[40vh] object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>

              {/* Scrollable info */}
              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3">
                <div>
                  <span className="text-[10px] font-bold tracking-[0.2em] text-primary uppercase">Article</span>
                  <h2 className="text-xl font-black tracking-tight text-on-surface leading-tight">
                    {activeCard.articleNumber || activeCard.title}
                  </h2>
                  <p className="flex items-center gap-1.5 text-xs text-on-surface-variant mt-1">
                    <Calendar size={13} className="text-outline" />
                    {new Date(activeCard.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                  </p>
                </div>
                {activeCard.description && (
                  <p className="text-sm text-on-surface-variant leading-relaxed border-t border-outline-variant/30 pt-3">
                    {activeCard.description}
                  </p>
                )}
              </div>

              {/* Sticky footer actions — always visible on every screen size */}
              <div className="flex-shrink-0 border-t border-outline-variant/20 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex gap-2.5">
                <button
                  onClick={() => handleShare(activeCard)}
                  className="flex-1 py-3 rounded-xl bg-primary text-white font-bold text-xs uppercase tracking-wider hover:bg-primary-container cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 shadow-md"
                >
                  {sharingId === activeCard.id ? (
                    <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  ) : (
                    <><Share2 size={14} /> Share</>
                  )}
                </button>
                <button
                  onClick={() => handleDownload(activeCard)}
                  className="w-12 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface flex items-center justify-center cursor-pointer active:scale-95"
                  title="Download"
                >
                  {downloadingId === activeCard.id ? (
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Download size={18} />
                  )}
                </button>
                <button
                  onClick={() => setPendingDelete(activeCard)}
                  className="w-12 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center justify-center cursor-pointer active:scale-95"
                  title="Delete"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete confirmation */}
      <AnimatePresence>
        {pendingDelete && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-5">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => (deletingId ? null : setPendingDelete(null))}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative bg-white rounded-3xl shadow-2xl w-full max-w-xs p-6 z-10 text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-3">
                <AlertTriangle size={24} />
              </div>
              <h3 className="text-base font-black text-on-surface">Delete this item?</h3>
              <p className="text-xs text-on-surface-variant mt-1.5 leading-relaxed">
                {pendingDelete.articleNumber ? `Article ${pendingDelete.articleNumber}` : pendingDelete.title} will be
                permanently removed from the store. This cannot be undone.
              </p>
              <div className="flex gap-2.5 mt-5">
                <button
                  onClick={() => setPendingDelete(null)}
                  disabled={!!deletingId}
                  className="flex-1 py-2.5 rounded-xl bg-surface-container text-on-surface font-bold text-xs uppercase tracking-wider hover:bg-surface-container-high cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDelete}
                  disabled={!!deletingId}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-rose-700 cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  {deletingId ? (
                    <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  ) : (
                    <><Trash2 size={14} /> Delete</>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
