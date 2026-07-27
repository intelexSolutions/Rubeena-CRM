import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ArrowLeft, Download, Share2, Calendar, X, Sparkles, Search, HelpCircle } from "lucide-react";
import { CardItem, ViewName } from "../types";

interface SearchViewProps {
  cards: CardItem[];
  onNavigate: (view: ViewName) => void;
}

export default function SearchView({ cards, onNavigate }: SearchViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [searchedCard, setSearchedCard] = useState<CardItem | null>(null);
  const [activeCard, setActiveCard] = useState<CardItem | null>(null);
  
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);

  const handleSearch = () => {
    if (!searchQuery.trim()) return;

    // Normalize query to match "001", "002", "003" format
    const trimmed = searchQuery.trim();
    let normalized = trimmed;
    if (/^\d+$/.test(trimmed)) {
      normalized = trimmed.padStart(3, "0");
    }

    const matched = cards.find(
      (c) => c.articleNumber === normalized || c.id.includes(normalized)
    );

    setSearchedCard(matched || null);
    setHasSearched(true);
  };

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
  const handleShare = async (e: React.MouseEvent, card: CardItem) => {
    e.stopPropagation();
    if (sharingId) return;
    setSharingId(card.id);

    try {
      const response = await fetch(card.imageUrl);
      if (!response.ok) throw new Error("Could not load image");
      const blob = await response.blob();
      const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
      const file = new File([blob], `article-${card.articleNumber || "image"}.${ext}`, {
        type: blob.type || "image/jpeg",
      });

      // Preferred: native share sheet with the image file attached.
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: card.title || `Article ${card.articleNumber || ""}`,
          });
          return;
        } catch (err: any) {
          if (err?.name === "AbortError") return; // user closed the sheet — fine
          // Native share failed for another reason — fall back to download.
        }
      }
      // Desktop / unsupported / failed share: download the image to share manually.
      downloadBlob(blob, file.name);
    } catch (err) {
      console.error("Share failed:", err);
      window.open(card.imageUrl, "_blank", "noopener,noreferrer");
    } finally {
      setSharingId(null);
    }
  };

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
                  type="text"
                  pattern="[0-9]*"
                  inputMode="numeric"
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

        {/* Results Container displayed below */}
        <div className="flex-grow">
          <AnimatePresence mode="wait">
            {hasSearched && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.25 }}
                className="space-y-6"
              >
                {searchedCard ? (
                  <div 
                    onClick={() => setActiveCard(searchedCard)}
                    className="bg-white rounded-[2rem] overflow-hidden shadow-xs border border-outline-variant/60 cursor-pointer hover:shadow-md transition-all group duration-200"
                  >
                    {/* Card Image */}
                    <div className="aspect-[4/3] w-full overflow-hidden relative bg-surface-container">
                      <img
                        src={searchedCard.imageUrl}
                        alt={searchedCard.title}
                        className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-500"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute top-4 left-4 bg-slate-900/90 backdrop-blur-md text-white text-[10px] font-mono font-bold uppercase tracking-wider px-3 py-1.5 rounded-full flex items-center gap-1.5 shadow-md">
                        <Sparkles size={11} className="text-primary" />
                        Article {searchedCard.articleNumber}
                      </div>
                    </div>

                    {/* Card Details */}
                    <div className="p-6">
                      <div className="flex justify-between items-center">
                        <h3 className="font-black text-xl text-on-surface tracking-tight group-hover:text-primary transition-colors">
                          Article {searchedCard.articleNumber}
                        </h3>
                        
                        {/* Quick action buttons */}
                        <div className="flex gap-2.5 flex-shrink-0">
                          {/* Download */}
                          <button
                            onClick={(e) => handleDownload(e, searchedCard)}
                            disabled={downloadingId === searchedCard.id}
                            className="w-10 h-10 rounded-xl flex items-center justify-center bg-surface-container-low border border-outline-variant/40 hover:bg-primary hover:text-white text-primary transition-all duration-150 cursor-pointer shadow-xs"
                            title="Download"
                          >
                            {downloadingId === searchedCard.id ? (
                              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                            ) : (
                              <Download size={16} strokeWidth={2.5} />
                            )}
                          </button>

                          {/* Share */}
                          <button
                            onClick={(e) => handleShare(e, searchedCard)}
                            className="w-10 h-10 rounded-xl flex items-center justify-center bg-surface-container-low border border-outline-variant/40 hover:bg-primary hover:text-white text-primary transition-all duration-150 relative cursor-pointer shadow-xs"
                            title="Share"
                          >
                            {sharingId === searchedCard.id ? (
                              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                            ) : (
                              <Share2 size={16} strokeWidth={2.5} />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="bg-white rounded-[2rem] border border-outline-variant/60 p-8 text-center"
                  >
                    <div className="w-14 h-14 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                      <HelpCircle size={28} />
                    </div>
                    <h3 className="text-base font-black text-on-surface">Article Code Not Located</h3>
                    <p className="text-xs text-on-surface-variant max-w-xs mx-auto mt-2 leading-relaxed">
                      We couldn't find an active footwear item matching "<span className="font-bold">{searchQuery}</span>". Please query article <span className="font-bold">001</span>, <span className="font-bold">002</span>, or <span className="font-bold">003</span>.
                    </p>
                  </motion.div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Detail Modal Component */}
      <AnimatePresence>
        {activeCard && (
          <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-0 sm:p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setActiveCard(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />

            {/* Modal Box */}
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden z-10 flex flex-col max-h-[90vh] sm:max-h-[85vh]"
            >
              {/* Header actions */}
              <div className="absolute top-4 right-4 z-20">
                <button
                  onClick={() => setActiveCard(null)}
                  className="w-9 h-9 rounded-full bg-black/50 text-white hover:bg-black/70 flex items-center justify-center cursor-pointer transition-all active:scale-95 shadow-md"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Scrollable content */}
              <div className="overflow-y-auto pb-8">
                {/* Main Large Image */}
                <div className="w-full aspect-video bg-black relative">
                  <img
                    src={activeCard.imageUrl}
                    alt={activeCard.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>

                {/* Info Block */}
                <div className="p-6 space-y-6">
                  {/* Category & Title */}
                  <div>
                    <h2 className="text-2xl font-black tracking-tight text-on-surface">
                      Article {activeCard.articleNumber || "N/A"}
                    </h2>
                  </div>

                  {/* Metadata List */}
                  <div className="border-t border-outline-variant/30 pt-4">
                    <div className="flex items-center gap-2.5 text-xs text-on-surface-variant">
                      <Calendar size={14} className="text-outline" />
                      <div>
                        <p className="text-[10px] uppercase font-bold text-outline">Date Added</p>
                        <p className="font-semibold mt-0.5">
                          {new Date(activeCard.createdAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            year: "numeric"
                          })}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Download/Share Actions */}
                  <div className="flex gap-4 pt-2 justify-center">
                    <button
                      onClick={(e) => handleDownload(e, activeCard)}
                      disabled={downloadingId === activeCard.id}
                      className="w-12 h-12 rounded-xl flex items-center justify-center bg-slate-900 hover:bg-slate-800 text-white transition-all duration-150 cursor-pointer shadow-md disabled:opacity-50"
                      title="Download"
                    >
                      {downloadingId === activeCard.id ? (
                        <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Download size={20} strokeWidth={2.5} />
                      )}
                    </button>
                    
                    <button
                      onClick={(e) => handleShare(e, activeCard)}
                      className="w-12 h-12 rounded-xl border border-outline-variant/60 hover:bg-slate-50 text-on-surface flex items-center justify-center cursor-pointer transition-all active:scale-95 shadow-sm"
                      title="Share"
                    >
                      {sharingId === activeCard.id ? (
                        <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Share2 size={20} strokeWidth={2.5} />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
