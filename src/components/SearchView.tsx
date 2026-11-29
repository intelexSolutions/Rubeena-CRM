import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ArrowLeft, Download, Share2, Calendar, X, Sparkles, Search, HelpCircle, Tag } from "lucide-react";
import { CardItem, ViewName } from "../types";
import { useBackButton } from "../lib/useBackButton";
import ImageViewer from "./ImageViewer";

interface SearchViewProps {
  cards: CardItem[];
  onNavigate: (view: ViewName) => void;
}

export default function SearchView({ cards, onNavigate }: SearchViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [searchedCard, setSearchedCard] = useState<CardItem | null>(null);

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [activeVariantIndex, setActiveVariantIndex] = useState(0);
  const [showShareOptions, setShowShareOptions] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);

  // Pop the keyboard automatically when the search tab opens — no need to tap
  // the field first. (autoFocus alone is unreliable after a view transition.)
  useEffect(() => {
    if (!hasSearched) inputRef.current?.focus();
  }, [hasSearched]);

  // Match the upload-side normalisation exactly: a purely numeric code is
  // left-padded to 3 digits ("25" → "025"), anything else is kept as-is.
  // Longer codes keep their length, so "025" and "0025" stay distinct.
  const normalizeArticle = (raw: string) => {
    const t = raw.trim();
    return /^\d+$/.test(t) ? t.padStart(3, "0") : t;
  };

  const handleSearch = () => {
    if (!searchQuery.trim()) return;

    const normalized = normalizeArticle(searchQuery);

    // Exact article-number match only (no fuzzy/substring matching).
    const matched = cards.find(
      (c) => c.articleNumber && normalizeArticle(c.articleNumber) === normalized
    );

    setSearchedCard(matched || null);
    setHasSearched(true);
  };

  // Return from the result page back to the search form.
  const resetSearch = () => {
    setHasSearched(false);
    setSearchedCard(null);
    setSearchQuery("");
    setActiveVariantIndex(0);
    setShowShareOptions(false);
  };

  // Hardware/browser Back on the result page returns to the search form.
  useBackButton(hasSearched, resetSearch);

  const handleDownload = async (e: React.MouseEvent, card: CardItem) => {
    e.stopPropagation();
    if (downloadingId) return;
    setDownloadingId(card.id);

    try {
      const response = await fetch(card.imageUrl);
      if (response && response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `article-${card.articleNumber || "footwear"}.jpg`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      } else {
        window.open(card.imageUrl, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      window.open(card.imageUrl, "_blank", "noopener,noreferrer");
    } finally {
      setTimeout(() => setDownloadingId(null), 1500);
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

  // Share the actual IMAGE FILE via the native share sheet (WhatsApp, Instagram…).
  const handleShare = async (e: React.MouseEvent, card: CardItem, targetUrl?: string, label?: string) => {
    e.stopPropagation();
    if (sharingId) return;
    setSharingId(card.id);

    try {
      const urlToFetch = targetUrl || card.imageUrl;
      const response = await fetch(urlToFetch);
      if (!response.ok) throw new Error("Could not load image");
      const blob = await response.blob();
      const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
      const file = new File([blob], `article-${card.articleNumber || "image"}${label ? `-${label}` : ""}.${ext}`, {
        type: blob.type || "image/jpeg",
      });

      // Caption sent alongside the image: article number (+ price if set).
      const caption = `Article ${card.articleNumber || ""}`.trim() +
        (card.price ? ` — ₹${card.price}` : "");

      // Preferred: native share sheet with the image file attached.
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: caption,
            text: caption,
          });
          return;
        } catch (err: any) {
          if (err?.name === "AbortError") return; // user closed the sheet — fine
        }
      }
      downloadBlob(blob, file.name);
    } catch (err) {
      console.error("Share failed:", err);
      window.open(targetUrl || card.imageUrl, "_blank", "noopener,noreferrer");
    } finally {
      setSharingId(null);
      setShowShareOptions(false);
    }
  };

  const handleShareAll = async (e: React.MouseEvent, card: CardItem, allImages: { imageUrl: string; label: string }[]) => {
    e.stopPropagation();
    if (sharingId) return;
    setSharingId(card.id);

    try {
      const targetImages = allImages.slice(0, 10);
      const files = await Promise.all(
        targetImages.map(async (item, i) => {
          const res = await fetch(item.imageUrl);
          if (!res.ok) throw new Error("Could not load image");
          const blob = await res.blob();
          return new File([blob], `article-${card.articleNumber || "image"}-${i + 1}.jpg`, {
            type: blob.type || "image/jpeg",
          });
        })
      );

      const caption = `Article ${card.articleNumber || ""}`.trim() +
        (card.price ? ` — ₹${card.price}` : "");

      if (typeof navigator.canShare === "function" && navigator.canShare({ files })) {
        try {
          await navigator.share({ files, title: caption, text: caption });
          return;
        } catch (err: any) {
          if (err?.name === "AbortError") return;
        }
      }
      for (const f of files) {
        downloadBlob(f, f.name);
        await new Promise((r) => setTimeout(r, 200));
      }
    } catch (err) {
      console.error("Share all failed:", err);
    } finally {
      setSharingId(null);
      setShowShareOptions(false);
    }
  };

  // ─── RESULT PAGE ─── shown full-screen after a successful lookup.
  if (hasSearched && searchedCard) {
    const card = searchedCard;
    const allImages = [
      { id: card.id, imageUrl: card.imageUrl, label: "Main" },
      ...(card.variants || []).map((v, i) => ({
        id: v.id,
        imageUrl: v.imageUrl,
        label: `Var ${i + 1}`,
      })),
    ];
    const currentImage = allImages[activeVariantIndex] || allImages[0];

    return (
      <motion.div
        key="result-page"
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        className="flex-grow flex flex-col pb-24 w-full max-w-lg mx-auto min-h-screen"
      >
        {/* Header with back-to-search */}
        <header className="sticky top-0 z-40 bg-surface/90 backdrop-blur-md w-full border-b border-outline-variant/10">
          <div className="flex items-center gap-3 px-4 h-16">
            <button
              onClick={resetSearch}
              className="w-10 h-10 rounded-xl flex items-center justify-center bg-white border border-outline-variant/60 hover:bg-surface-container-high active:scale-95 transition-all cursor-pointer text-on-surface"
            >
              <ArrowLeft size={20} />
            </button>
            <div className="flex flex-col">
              <span className="text-[10px] font-bold tracking-[0.2em] text-on-surface-variant uppercase">
                Search Result
              </span>
              <h1 className="text-sm font-black tracking-tight text-on-surface">
                Article {card.articleNumber}
              </h1>
            </div>
          </div>
        </header>

        <main className="flex-grow flex flex-col p-4 gap-4">
          {/* Large image — tap to open the full-screen viewer */}
          <div className="space-y-2">
            <button
              onClick={() => setViewerOpen(true)}
              className="w-full bg-black rounded-3xl overflow-hidden flex items-center justify-center shadow-sm border border-outline-variant/40 cursor-zoom-in active:scale-[0.99] transition-transform relative"
            >
              <img
                src={currentImage.imageUrl}
                alt={card.title}
                className="w-full max-h-[55vh] object-contain"
                referrerPolicy="no-referrer"
              />
              {allImages.length > 1 && (
                <span className="absolute bottom-3 right-3 text-[10px] font-bold bg-black/60 text-white px-2.5 py-1 rounded-full backdrop-blur-sm">
                  {currentImage.label} ({activeVariantIndex + 1}/{allImages.length})
                </span>
              )}
            </button>

            {/* Thumbnail switcher when variants exist */}
            {allImages.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto py-1 px-0.5">
                {allImages.map((img, idx) => (
                  <button
                    key={img.id}
                    onClick={() => setActiveVariantIndex(idx)}
                    className={`relative flex-shrink-0 w-14 h-14 rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                      activeVariantIndex === idx
                        ? "border-primary scale-102 shadow-sm"
                        : "border-outline-variant/40 opacity-70 hover:opacity-100"
                    }`}
                  >
                    <img src={img.imageUrl} alt={img.label} className="w-full h-full object-cover" />
                    <span className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[8px] font-bold text-center py-0.5">
                      {img.label}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <AnimatePresence>
            {viewerOpen && (
              <ImageViewer
                images={allImages.map((img) => ({
                  src: img.imageUrl,
                  caption: `Article ${card.articleNumber || ""} (${img.label})`,
                }))}
                initialIndex={activeVariantIndex}
                onClose={() => setViewerOpen(false)}
              />
            )}
          </AnimatePresence>

          {/* Details */}
          <div className="bg-white rounded-3xl border border-outline-variant/60 shadow-xs p-5">
            <div className="flex items-center gap-2 mb-3">
              <span className="bg-slate-900 text-white text-[10px] font-mono font-bold uppercase tracking-wider px-3 py-1.5 rounded-full flex items-center gap-1.5">
                <Sparkles size={11} className="text-primary" />
                Article {card.articleNumber}
              </span>
              {card.variants && card.variants.length > 0 && (
                <span className="bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full">
                  {card.variants.length + 1} Images / Variants
                </span>
              )}
            </div>

            <h2 className="text-2xl font-black tracking-tight text-on-surface">
              Article {card.articleNumber || "N/A"}
            </h2>

            {card.price && (
              <div className="flex items-center gap-2 mt-2">
                <Tag size={15} className="text-primary" />
                <span className="text-xl font-black text-primary">₹{card.price}</span>
              </div>
            )}

            <div className="border-t border-outline-variant/30 pt-3 mt-3">
              <div className="flex items-center gap-2.5 text-xs text-on-surface-variant">
                <Calendar size={14} className="text-outline" />
                <div>
                  <p className="text-[10px] uppercase font-bold text-outline">Date Added</p>
                  <p className="font-semibold mt-0.5">
                    {new Date(card.createdAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                </div>
              </div>
            </div>

            {card.description && (
              <p className="text-sm text-on-surface-variant leading-relaxed mt-3">
                {card.description}
              </p>
            )}
          </div>

          {/* Action buttons — inline so they clear the bottom navbar */}
          <div className="flex flex-col gap-2">
            <div className="flex gap-2.5">
              <button
                onClick={(e) => {
                  if (allImages.length > 1) {
                    setShowShareOptions(true);
                  } else {
                    handleShare(e, card);
                  }
                }}
                className="flex-1 py-3.5 rounded-xl bg-primary text-white font-bold text-xs uppercase tracking-wider hover:bg-primary-container cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 shadow-md"
              >
                {sharingId === card.id ? (
                  <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <><Share2 size={15} /> Share</>
                )}
              </button>
              <button
                onClick={(e) => handleDownload(e, card)}
                disabled={downloadingId === card.id}
                className="w-14 rounded-xl flex items-center justify-center bg-surface-container hover:bg-surface-container-high text-on-surface cursor-pointer active:scale-95 disabled:opacity-50"
                title="Download"
              >
                {downloadingId === card.id ? (
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Download size={18} strokeWidth={2.5} />
                )}
              </button>
            </div>
          </div>

          {/* Share options popup if article has multiple variants */}
          <AnimatePresence>
            {showShareOptions && (
              <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-4">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setShowShareOptions(false)}
                  className="absolute inset-0 bg-black/60 backdrop-blur-xs"
                />
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 30 }}
                  className="relative bg-white rounded-3xl p-5 w-full max-w-sm z-10 space-y-3"
                >
                  <h3 className="text-sm font-black text-on-surface">Share Article {card.articleNumber}</h3>
                  <p className="text-xs text-on-surface-variant">Choose which image(s) you would like to share:</p>
                  
                  <button
                    onClick={(e) => handleShare(e, card, currentImage.imageUrl, currentImage.label)}
                    className="w-full py-3 px-4 bg-surface-container hover:bg-surface-container-high rounded-xl text-left flex items-center justify-between font-bold text-xs cursor-pointer text-on-surface transition-all active:scale-98"
                  >
                    <span>Share Selected Image ({currentImage.label})</span>
                    <Share2 size={14} className="text-primary" />
                  </button>

                  <button
                    onClick={(e) => handleShareAll(e, card, allImages)}
                    className="w-full py-3 px-4 bg-primary text-white rounded-xl text-left flex items-center justify-between font-bold text-xs cursor-pointer transition-all active:scale-98 shadow-sm"
                  >
                    <span>Share All {allImages.length} Images</span>
                    <Share2 size={14} />
                  </button>

                  <button
                    onClick={() => setShowShareOptions(false)}
                    className="w-full py-2.5 text-center text-xs font-semibold text-outline hover:text-on-surface cursor-pointer"
                  >
                    Cancel
                  </button>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </main>
      </motion.div>
    );
  }

  // ─── SEARCH FORM ─── (default, and "not found" state)
  return (
    <div id="view-search" className="flex-grow flex flex-col pb-24 w-full max-w-lg mx-auto min-h-screen relative">
      {/* Sticky Top Header bar with Back Button */}
      <header className="sticky top-0 z-40 bg-surface/90 backdrop-blur-md w-full border-b border-outline-variant/10">
        <div className="flex items-center gap-3 px-4 h-16">
          <button
            onClick={() => onNavigate("home")}
            className="w-10 h-10 rounded-xl flex items-center justify-center bg-white border border-outline-variant/60 hover:bg-surface-container-high active:scale-95 transition-all cursor-pointer text-on-surface"
          >
            <ArrowLeft size={20} />
          </button>

          <div className="flex flex-col">
            <span className="text-[10px] font-bold tracking-[0.2em] text-on-surface-variant uppercase">Archive Retrieval</span>
            <h1 className="text-sm font-black tracking-tight text-on-surface">Footwear Factory Search</h1>
          </div>
        </div>
      </header>

      {/* Main layout containing the search form and results */}
      <main className="p-4 flex-grow flex flex-col">
        {/* Animated layout box to support shifting center-center to top-center */}
        <motion.div
          layout
          transition={{ type: "spring", damping: 25, stiffness: 180 }}
          className={`flex flex-col w-full ${
            hasSearched ? "pt-4 pb-6" : "my-auto py-12"
          }`}
        >
          {/* Main Title / Inscription (only visible prior to search) */}
          {!hasSearched && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center mb-8"
            >
              <span className="text-[10px] font-bold tracking-[0.25em] text-primary uppercase mb-2 block">Ladies Footwear Directory</span>
              <h2 className="text-3xl font-black tracking-tight text-on-surface">Article Query</h2>
              <p className="text-xs text-on-surface-variant/80 mt-2 max-w-xs mx-auto">
                Enter the three-digit article code to retrieve manufacturing catalog details.
              </p>
            </motion.div>
          )}

          {/* Search Card Container */}
          <div className="bg-white rounded-[2rem] border border-outline-variant/60 shadow-xs p-6 space-y-4 w-full">
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant/80 pl-1">
                Footwear Article Number
              </label>
              <div className="relative flex items-center h-12 bg-surface-container-low rounded-2xl border border-outline-variant/60 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary transition-all px-4">
                <Search size={18} className="text-on-surface-variant/50 mr-2.5 flex-shrink-0" />
                <input
                  ref={inputRef}
                  autoFocus
                  type="text"
                  inputMode="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleSearch();
                    }
                  }}
                  placeholder="e.g. 001, 002, 003"
                  className="bg-transparent border-none focus:outline-none w-full text-on-surface placeholder-on-surface-variant/30 font-bold text-sm tracking-widest"
                />
                {searchQuery && (
                  <button
                    onClick={() => {
                      setSearchQuery("");
                      setHasSearched(false);
                      setSearchedCard(null);
                    }}
                    className="text-on-surface-variant hover:text-on-surface p-1 cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>

            {/* Centered Search Button below text field */}
            <div className="flex justify-center pt-2">
              <button
                onClick={handleSearch}
                disabled={!searchQuery.trim()}
                className="w-full py-3 bg-slate-900 text-white rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-150 cursor-pointer flex items-center justify-center gap-2"
              >
                <Search size={14} strokeWidth={2.5} />
                <span>Locate Footwear</span>
              </button>
            </div>
          </div>
        </motion.div>

        {/* Not-found message */}
        <div className="flex-grow">
          <AnimatePresence mode="wait">
            {hasSearched && !searchedCard && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.25 }}
                className="bg-white rounded-[2rem] border border-outline-variant/60 p-8 text-center"
              >
                <div className="w-14 h-14 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <HelpCircle size={28} />
                </div>
                <h3 className="text-base font-black text-on-surface">Article Code Not Located</h3>
                <p className="text-xs text-on-surface-variant max-w-xs mx-auto mt-2 leading-relaxed">
                  We couldn't find an active footwear item matching "<span className="font-bold">{searchQuery}</span>". Please check the article number and try again.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
