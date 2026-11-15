import { useMemo, useRef, useState, type TouchEvent } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowLeft,
  Trash2,
  Calendar,
  ImageOff,
  AlertTriangle,
  Share2,
  Download,
  ChevronLeft,
  ChevronRight,
  Tag,
  Check,
  Layers,
  X,
  Sparkles,
} from "lucide-react";
import { CardItem, ViewName } from "../types";
import { useBackButton } from "../lib/useBackButton";
import ImageViewer from "./ImageViewer";

async function stampImageWithLabel(imageBlob: Blob, textToStamp: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(imageBlob);

    img.onload = () => {
      const canvas = document.createElement("canvas");
      const labelHeight = Math.floor(img.height * 0.1);
      canvas.width = img.width;
      canvas.height = img.height + labelHeight;
      const ctx = canvas.getContext("2d");

      if (!ctx) return reject("Canvas not supported");

      ctx.drawImage(img, 0, 0);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, img.height, canvas.width, labelHeight);

      const fontSize = Math.floor(labelHeight * 0.6);
      ctx.font = `bold ${fontSize}px sans-serif`;
      ctx.fillStyle = "#000000";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(textToStamp, canvas.width / 2, img.height + labelHeight / 2);

      canvas.toBlob((stampedBlob) => {
        URL.revokeObjectURL(url);
        if (stampedBlob) resolve(stampedBlob);
        else reject("Failed to create blob");
      }, "image/jpeg", 0.95);
    };

    img.onerror = () => reject("Image failed to load");
    img.src = url;
  });
}

interface GalleryViewProps {
  cards: CardItem[];
  onNavigate: (view: ViewName) => void;
  onDelete: (id: string) => Promise<void>;
  // Only maintainers can delete catalog items.
  canDelete?: boolean;
}

type DateFilter = "all" | "today" | "7d" | "30d";
type SortOrder = "newest" | "oldest";

const DATE_FILTERS: { id: DateFilter; label: string }[] = [
  { id: "all", label: "All time" },
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
];

interface SelectedImageItem {
  card: CardItem;
  imageId: string;
  imageUrl: string;
  label: string;
}

export default function GalleryView({ cards, onNavigate, onDelete, canDelete = false }: GalleryViewProps) {
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [activeCard, setActiveCard] = useState<CardItem | null>(null);
  const [activeVariantIndex, setActiveVariantIndex] = useState(0);
  const [showDetailShareOptions, setShowDetailShareOptions] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<CardItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);

  // Multi-select state: Map of cardId -> Set of selected image IDs
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedVariantsMap, setSelectedVariantsMap] = useState<Map<string, Set<string>>>(new Map());
  const [variantPickerCard, setVariantPickerCard] = useState<CardItem | null>(null);

  // Batch share modal state (for sharing 10+ images)
  const [batchShareOpen, setBatchShareOpen] = useState(false);
  const [batchItems, setBatchItems] = useState<SelectedImageItem[]>([]);
  const [batchProcessedIdx, setBatchProcessedIdx] = useState<Set<number>>(new Set());

  const [isMultiProcessing, setIsMultiProcessing] = useState(false);
  const [pendingMultiDelete, setPendingMultiDelete] = useState(false);

  // Track the horizontal swipe on the detail image to move between items.
  const touchStartX = useRef<number | null>(null);
  const touchMoved = useRef(false);

  // Hardware/browser Back navigation
  useBackButton(!!activeCard, () => {
    setActiveCard(null);
    setActiveVariantIndex(0);
    setShowDetailShareOptions(false);
  });
  useBackButton(showDetailShareOptions, () => setShowDetailShareOptions(false));
  useBackButton(!!pendingDelete, () => setPendingDelete(null));
  useBackButton(!!variantPickerCard, () => setVariantPickerCard(null));
  useBackButton(batchShareOpen, () => setBatchShareOpen(false));
  useBackButton(isSelectionMode, () => {
    setIsSelectionMode(false);
    setSelectedVariantsMap(new Map());
  });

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

  // Position of the open item within the current (filtered) list, for swipe/arrow nav.
  const currentIndex = activeCard ? filtered.findIndex((c) => c.id === activeCard.id) : -1;
  const goToOffset = (delta: number) => {
    if (currentIndex === -1) return;
    const next = filtered[currentIndex + delta];
    if (next) {
      setActiveCard(next);
      setActiveVariantIndex(0);
    }
  };

  const onTouchStart = (e: TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchMoved.current = false;
  };
  const onTouchMove = (e: TouchEvent) => {
    if (touchStartX.current !== null && Math.abs(e.touches[0].clientX - touchStartX.current) > 10) {
      touchMoved.current = true;
    }
  };
  const onTouchEnd = (e: TouchEvent) => {
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) > 60) {
      goToOffset(dx < 0 ? 1 : -1);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeletingId(pendingDelete.id);
    try {
      await onDelete(pendingDelete.id);
      setPendingDelete(null);
      setActiveCard(null);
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

  // ─── SINGLE CARD SHARE HANDLERS ───
  const handleShare = async (card: CardItem, targetUrl?: string, label?: string) => {
    if (sharingId) return;
    setSharingId(card.id);
    try {
      const urlToFetch = targetUrl || card.imageUrl;
      const res = await fetch(urlToFetch);
      if (!res.ok) throw new Error("Could not load image");
      const blob = await res.blob();
      const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
      const file = new File([blob], `article-${card.articleNumber || "image"}${label ? `-${label}` : ""}.${ext}`, {
        type: blob.type || "image/jpeg",
      });
      const caption =
        `Article ${card.articleNumber || ""}`.trim() + (card.price ? ` — ₹${card.price}` : "");
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: caption, text: caption });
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
      setShowDetailShareOptions(false);
    }
  };

  const handleShareAllSingleCard = async (
    card: CardItem,
    allImages: { imageUrl: string; label: string }[]
  ) => {
    if (sharingId) return;
    setSharingId(card.id);
    try {
      const files: File[] = [];
      for (let i = 0; i < allImages.length; i++) {
        const item = allImages[i];
        const res = await fetch(item.imageUrl);
        const blob = await res.blob();
        const file = new File(
          [blob],
          `article-${card.articleNumber || "image"}-${item.label.replace(/\s+/g, "_")}.jpg`,
          { type: "image/jpeg" }
        );
        files.push(file);
      }

      const caption =
        `Article ${card.articleNumber || ""}`.trim() + (card.price ? ` — ₹${card.price}` : "");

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
      setShowDetailShareOptions(false);
    }
  };

  const handleDownload = async (card: CardItem, targetUrl?: string, label?: string) => {
    if (downloadingId) return;
    setDownloadingId(card.id);
    try {
      const urlToFetch = targetUrl || card.imageUrl;
      const res = await fetch(urlToFetch);
      const blob = await res.blob();
      downloadBlob(blob, `article-${card.articleNumber || "image"}${label ? `-${label}` : ""}.jpg`);
    } catch (err) {
      window.open(targetUrl || card.imageUrl, "_blank", "noopener,noreferrer");
    } finally {
      setTimeout(() => setDownloadingId(null), 800);
    }
  };

  // ─── MULTI-SELECT HANDLERS ───
  const longPressRef = useRef<{ timer: NodeJS.Timeout | null; triggered: boolean }>({
    timer: null,
    triggered: false,
  });

  const startLongPress = (cardId: string) => {
    if (isSelectionMode) return;
    longPressRef.current.triggered = false;
    longPressRef.current.timer = setTimeout(() => {
      longPressRef.current.triggered = true;
      setIsSelectionMode(true);
      // By default: ONLY 1 image (the primary card) is selected!
      setSelectedVariantsMap(new Map([[cardId, new Set([cardId])]]));
      if (typeof window !== "undefined" && window.navigator && window.navigator.vibrate) {
        window.navigator.vibrate(50);
      }
    }, 500);
  };

  const endLongPress = () => {
    if (longPressRef.current.timer) {
      clearTimeout(longPressRef.current.timer);
      longPressRef.current.timer = null;
    }
  };

  // Clicking an article card in selection mode:
  // By default, selects ONLY 1 image (the primary image) of that article.
  const toggleSelection = (cardId: string) => {
    setSelectedVariantsMap((prev) => {
      const next = new Map<string, Set<string>>(prev);
      if (next.has(cardId)) {
        next.delete(cardId);
      } else {
        // Default: Only 1 image is selected
        next.set(cardId, new Set<string>([cardId]));
      }

      if (next.size === 0) {
        setTimeout(() => setIsSelectionMode(false), 0);
      }
      return next;
    });
  };

  const toggleVariantSelection = (cardId: string, imageId: string) => {
    setSelectedVariantsMap((prev) => {
      const next = new Map<string, Set<string>>(prev);
      const existing = next.get(cardId);
      const set = new Set<string>();
      if (existing) {
        existing.forEach((id) => set.add(id));
      }
      if (set.has(imageId)) {
        set.delete(imageId);
      } else {
        set.add(imageId);
      }
      if (set.size === 0) {
        next.delete(cardId);
      } else {
        next.set(cardId, set);
      }
      return next;
    });
  };

  const selectAllVariantsForCard = (card: CardItem) => {
    setSelectedVariantsMap((prev) => {
      const next = new Map<string, Set<string>>(prev);
      const allIds = [card.id, ...(card.variants || []).map((v) => v.id)];
      next.set(card.id, new Set<string>(allIds));
      return next;
    });
  };

  const selectOnlyMainForCard = (card: CardItem) => {
    setSelectedVariantsMap((prev) => {
      const next = new Map<string, Set<string>>(prev);
      next.set(card.id, new Set<string>([card.id]));
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedVariantsMap.size === filtered.length) {
      setSelectedVariantsMap(new Map<string, Set<string>>());
    } else {
      const next = new Map<string, Set<string>>();
      filtered.forEach((c) => {
        // Default: only the 1 primary image
        next.set(c.id, new Set<string>([c.id]));
      });
      setSelectedVariantsMap(next);
    }
  };

  const exitSelectionMode = () => {
    setIsSelectionMode(false);
    setSelectedVariantsMap(new Map<string, Set<string>>());
  };

  // Compute all individual image items selected across all cards
  const getSelectedItems = (): SelectedImageItem[] => {
    const list: SelectedImageItem[] = [];
    for (const [cardId, set] of selectedVariantsMap.entries()) {
      const card = cards.find((c) => c.id === cardId);
      if (!card) continue;
      if (set.has(card.id)) {
        list.push({ card, imageId: card.id, imageUrl: card.imageUrl, label: "Main" });
      }
      if (card.variants) {
        card.variants.forEach((v, idx) => {
          if (set.has(v.id)) {
            list.push({ card, imageId: v.id, imageUrl: v.imageUrl, label: `Var ${idx + 1}` });
          }
        });
      }
    }
    return list;
  };

  const totalSelectedImagesCount = useMemo(() => {
    let count = 0;
    for (const set of selectedVariantsMap.values()) {
      count += set.size;
    }
    return count;
  }, [selectedVariantsMap]);

  // Execute native share for a list of <= 10 items (Chromium Web Share limit compliant)
  const executeShareBatch = async (items: SelectedImageItem[]) => {
    const files: File[] = [];
    const articleNames: string[] = [];

    for (const item of items) {
      const res = await fetch(item.imageUrl);
      const blob = await res.blob();

      const textToStamp = item.card.articleNumber
        ? `Article ${item.card.articleNumber}`
        : item.card.title;
      const stampedBlob = await stampImageWithLabel(blob, textToStamp);

      const file = new File(
        [stampedBlob],
        `article-${item.card.articleNumber || "image"}-${item.label.replace(/\s+/g, "_")}.jpg`,
        { type: "image/jpeg" }
      );
      files.push(file);

      if (item.card.articleNumber) {
        articleNames.push(`• Article ${item.card.articleNumber} (${item.label})`);
      }
    }

    const captionText = `Above are the article numbers:\n${articleNames.join("\n")}`;

    if (typeof navigator.canShare === "function" && navigator.canShare({ files })) {
      try {
        await navigator.share({ files, text: captionText });
        return true;
      } catch (err: any) {
        if (err?.name !== "AbortError") console.error(err);
        return false;
      }
    } else {
      for (const file of files) {
        downloadBlob(file, file.name);
        await new Promise((r) => setTimeout(r, 200));
      }
      return true;
    }
  };

  const handleMultiShare = async () => {
    const items = getSelectedItems();
    if (items.length === 0) return;

    // If more than 10 images are selected, prompt with Batch Sharing
    if (items.length > 10) {
      setBatchItems(items);
      setBatchProcessedIdx(new Set());
      setBatchShareOpen(true);
      return;
    }

    // <= 10 items: share directly in 1 tap
    setIsMultiProcessing(true);
    try {
      await executeShareBatch(items);
      exitSelectionMode();
    } finally {
      setIsMultiProcessing(false);
    }
  };

  const handleMultiDownload = async () => {
    const items = getSelectedItems();
    if (items.length === 0) return;
    setIsMultiProcessing(true);
    try {
      for (const item of items) {
        const res = await fetch(item.imageUrl);
        const blob = await res.blob();
        downloadBlob(
          blob,
          `article-${item.card.articleNumber || "image"}-${item.label.replace(/\s+/g, "_")}.jpg`
        );
        await new Promise((r) => setTimeout(r, 200));
      }
    } finally {
      setIsMultiProcessing(false);
      exitSelectionMode();
    }
  };

  const confirmMultiDelete = async () => {
    if (selectedVariantsMap.size === 0) return;
    setIsMultiProcessing(true);
    try {
      for (const cardId of selectedVariantsMap.keys()) {
        await onDelete(cardId);
      }
    } finally {
      setIsMultiProcessing(false);
      setPendingMultiDelete(false);
      exitSelectionMode();
    }
  };

  // ─── DETAIL PAGE ───
  if (activeCard) {
    const card = activeCard;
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
      <>
        <motion.div
          key="gallery-detail"
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex-grow flex flex-col pb-24 w-full max-w-lg mx-auto min-h-screen"
        >
          {/* Header with back-to-grid */}
          <header className="sticky top-0 z-40 bg-surface/90 backdrop-blur-md w-full border-b border-outline-variant/10">
            <div className="flex items-center gap-3 px-4 h-16">
              <button
                onClick={() => {
                  setActiveCard(null);
                  setActiveVariantIndex(0);
                }}
                className="w-10 h-10 rounded-xl flex items-center justify-center bg-white border border-outline-variant/60 hover:bg-surface-container-high active:scale-95 transition-all cursor-pointer text-on-surface"
              >
                <ArrowLeft size={20} />
              </button>
              <div className="flex flex-col">
                <span className="text-[10px] font-bold tracking-[0.2em] text-on-surface-variant uppercase">
                  Catalog Item
                </span>
                <h1 className="text-sm font-black tracking-tight text-on-surface">
                  {card.articleNumber ? `Article ${card.articleNumber}` : card.title}
                </h1>
              </div>
            </div>
          </header>

          <main className="flex-grow flex flex-col p-4 gap-4">
            {/* Large image with variant label & prev/next */}
            <div className="space-y-2">
              <div
                className="relative w-full bg-black rounded-3xl overflow-hidden flex items-center justify-center shadow-sm border border-outline-variant/40"
                onTouchStart={onTouchStart}
                onTouchMove={onTouchMove}
                onTouchEnd={onTouchEnd}
              >
                <img
                  src={currentImage.imageUrl}
                  alt={card.title}
                  onClick={() => {
                    if (!touchMoved.current) setViewerOpen(true);
                  }}
                  className="w-full max-h-[55vh] object-contain cursor-zoom-in select-none"
                  referrerPolicy="no-referrer"
                />

                {/* Prev / next item navigation */}
                {currentIndex > 0 && (
                  <button
                    onClick={() => goToOffset(-1)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-sm cursor-pointer active:scale-90 transition-all"
                    title="Previous"
                  >
                    <ChevronLeft size={22} />
                  </button>
                )}
                {currentIndex !== -1 && currentIndex < filtered.length - 1 && (
                  <button
                    onClick={() => goToOffset(1)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-sm cursor-pointer active:scale-90 transition-all"
                    title="Next"
                  >
                    <ChevronRight size={22} />
                  </button>
                )}

                {/* Variant position indicator */}
                {allImages.length > 1 ? (
                  <span className="absolute bottom-2 right-2 text-[10px] font-bold text-white/90 bg-black/55 backdrop-blur-sm px-2.5 py-1 rounded-full">
                    {currentImage.label} ({activeVariantIndex + 1}/{allImages.length})
                  </span>
                ) : (
                  currentIndex !== -1 && (
                    <span className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[10px] font-bold text-white/90 bg-black/45 backdrop-blur-sm px-2.5 py-1 rounded-full">
                      {currentIndex + 1} / {filtered.length}
                    </span>
                  )
                )}
              </div>

              {/* Variant switcher strip if article has variants */}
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
                    caption: `${card.articleNumber ? `Article ${card.articleNumber}` : card.title} (${img.label})`,
                  }))}
                  initialIndex={activeVariantIndex}
                  onClose={() => setViewerOpen(false)}
                />
              )}
            </AnimatePresence>

            {/* Details */}
            <div className="bg-white rounded-3xl border border-outline-variant/60 shadow-xs p-5 space-y-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-bold tracking-[0.2em] text-primary uppercase">Article</span>
                  {card.variants && card.variants.length > 0 && (
                    <span className="bg-primary/10 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full">
                      {card.variants.length + 1} Images / Variants
                    </span>
                  )}
                </div>
                <h2 className="text-2xl font-black tracking-tight text-on-surface leading-tight">
                  {card.articleNumber || card.title}
                </h2>
                {card.price && (
                  <p className="flex items-center gap-1.5 mt-1.5">
                    <Tag size={15} className="text-primary" />
                    <span className="text-xl font-black text-primary">₹{card.price}</span>
                  </p>
                )}
                <p className="flex items-center gap-1.5 text-xs text-on-surface-variant mt-1">
                  <Calendar size={13} className="text-outline" />
                  {new Date(card.createdAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
              </div>
              {card.description && (
                <p className="text-sm text-on-surface-variant leading-relaxed border-t border-outline-variant/30 pt-3">
                  {card.description}
                </p>
              )}
            </div>

            {/* Action buttons */}
            <div className="flex gap-2.5">
              <button
                onClick={() => {
                  if (allImages.length > 1) {
                    setShowDetailShareOptions(true);
                  } else {
                    handleShare(card);
                  }
                }}
                className="flex-1 py-3.5 rounded-xl bg-primary text-white font-bold text-xs uppercase tracking-wider hover:bg-primary-container cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 shadow-md"
              >
                {sharingId === card.id ? (
                  <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <Share2 size={15} /> Share
                  </>
                )}
              </button>
              <button
                onClick={() => handleDownload(card, currentImage.imageUrl, currentImage.label)}
                className="w-14 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface flex items-center justify-center cursor-pointer active:scale-95"
                title="Download"
              >
                {downloadingId === card.id ? (
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Download size={18} />
                )}
              </button>
              {canDelete && (
                <button
                  onClick={() => setPendingDelete(card)}
                  className="w-14 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center justify-center cursor-pointer active:scale-95"
                  title="Delete"
                >
                  <Trash2 size={18} />
                </button>
              )}
            </div>
          </main>
        </motion.div>

        {/* Share options popup for multi-variant article in detail page */}
        <AnimatePresence>
          {showDetailShareOptions && (
            <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowDetailShareOptions(false)}
                className="absolute inset-0 bg-black/60 backdrop-blur-xs"
              />
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 30 }}
                className="relative bg-white rounded-3xl p-5 w-full max-w-sm z-10 space-y-3"
              >
                <h3 className="text-sm font-black text-on-surface">
                  Share Article {card.articleNumber || card.title}
                </h3>
                <p className="text-xs text-on-surface-variant">Choose which image(s) you would like to share:</p>

                <button
                  onClick={() => {
                    setShowDetailShareOptions(false);
                    handleShare(card, currentImage.imageUrl, currentImage.label);
                  }}
                  className="w-full py-3 px-4 bg-surface-container hover:bg-surface-container-high rounded-xl text-left flex items-center justify-between font-bold text-xs cursor-pointer text-on-surface transition-all active:scale-98"
                >
                  <span>Share Current Image ({currentImage.label})</span>
                  <Share2 size={14} className="text-primary" />
                </button>

                <button
                  onClick={() => {
                    setShowDetailShareOptions(false);
                    handleShareAllSingleCard(card, allImages);
                  }}
                  className="w-full py-3 px-4 bg-primary text-white rounded-xl text-left flex items-center justify-between font-bold text-xs cursor-pointer transition-all active:scale-98 shadow-sm"
                >
                  <span>Share All {allImages.length} Images</span>
                  <Share2 size={14} />
                </button>

                <button
                  onClick={() => setShowDetailShareOptions(false)}
                  className="w-full py-2.5 text-center text-xs font-semibold text-outline hover:text-on-surface cursor-pointer"
                >
                  Cancel
                </button>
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
                      <>
                        <Trash2 size={14} /> Delete
                      </>
                    )}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </>
    );
  }

  // ─── MAIN GALLERY GRID ───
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
          <div className="flex flex-col flex-grow">
            <span className="text-[10px] font-bold tracking-[0.2em] text-on-surface-variant uppercase">
              Full Catalog
            </span>
            <h1 className="text-lg font-black tracking-tight text-on-surface">
              View All ({filtered.length})
            </h1>
          </div>
          {!isSelectionMode ? (
            <button
              onClick={() => setIsSelectionMode(true)}
              className="px-3 py-1.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg text-xs font-bold cursor-pointer active:scale-95 transition-all"
            >
              Select
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                onClick={handleSelectAll}
                className="px-3 py-1.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg text-xs font-bold cursor-pointer active:scale-95 transition-all"
              >
                All
              </button>
              <button
                onClick={exitSelectionMode}
                className="px-3 py-1.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg text-xs font-bold cursor-pointer active:scale-95 transition-all"
              >
                Cancel
              </button>
            </div>
          )}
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
                  sortOrder === o
                    ? "bg-slate-900 text-white"
                    : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
                }`}
              >
                {o}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Grid */}
      <main className="px-4 pt-2 flex-grow">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-20 text-on-surface-variant">
            <div className="w-14 h-14 rounded-2xl bg-surface-container flex items-center justify-center mb-4">
              <ImageOff size={26} className="text-outline" />
            </div>
            <p className="text-sm font-bold text-on-surface">Nothing here yet</p>
            <p className="text-xs mt-1 max-w-xs">
              No items match this date range. Try a wider range or upload a new article.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filtered.map((card) => {
              const isSelected = selectedVariantsMap.has(card.id);
              const selectedCount = selectedVariantsMap.get(card.id)?.size || 0;
              const totalVariants = 1 + (card.variants?.length || 0);
              const hasVariants = card.variants && card.variants.length > 0;

              return (
                <motion.div
                  key={card.id}
                  layout
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none" }}
                  onPointerDown={() => startLongPress(card.id)}
                  onPointerUp={endLongPress}
                  onPointerLeave={endLongPress}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={(e) => {
                    if (longPressRef.current.triggered) {
                      e.preventDefault();
                      longPressRef.current.triggered = false;
                      return;
                    }
                    if (isSelectionMode) toggleSelection(card.id);
                    else {
                      setActiveCard(card);
                      setActiveVariantIndex(0);
                    }
                  }}
                  className={`group relative bg-white rounded-2xl overflow-hidden border ${
                    isSelected ? "border-primary ring-2 ring-primary/50" : "border-outline-variant/60"
                  } shadow-xs text-left cursor-pointer active:scale-95 transition-all select-none`}
                >
                  {/* Selection checkbox badge */}
                  {isSelectionMode && (
                    <div className="absolute top-2 right-2 z-10">
                      <div
                        className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shadow-sm ${
                          isSelected ? "bg-primary border-primary" : "bg-black/30 border-white/90 backdrop-blur-sm"
                        }`}
                      >
                        {isSelected && <Check size={14} className="text-white" strokeWidth={3} />}
                      </div>
                    </div>
                  )}

                  <div className="aspect-square w-full overflow-hidden bg-surface-container relative">
                    <img
                      src={card.imageUrl}
                      alt={card.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      referrerPolicy="no-referrer"
                    />

                    {/* Variant badge when NOT in selection mode */}
                    {hasVariants && !isSelectionMode && (
                      <span className="absolute bottom-2 right-2 bg-black/60 text-white text-[9px] font-bold px-2 py-0.5 rounded-md backdrop-blur-sm flex items-center gap-1 shadow-sm">
                        <Layers size={10} /> +{card.variants?.length}
                      </span>
                    )}

                    {/* Variant customization button when SELECTED in selection mode */}
                    {isSelectionMode && hasVariants && isSelected && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setVariantPickerCard(card);
                        }}
                        className="absolute bottom-2 right-2 bg-primary text-white text-[9px] font-bold px-2 py-1 rounded-lg shadow-md flex items-center gap-1 cursor-pointer active:scale-95 hover:bg-primary-container z-10"
                        title="Choose variants"
                      >
                        <Layers size={10} /> {selectedCount}/{totalVariants}
                      </button>
                    )}
                  </div>

                  <div className="p-2.5">
                    <p className="text-xs font-bold text-on-surface truncate">
                      {card.articleNumber ? `Article ${card.articleNumber}` : card.title}
                    </p>
                    <div className="flex items-center justify-between mt-0.5">
                      <span className="text-[10px] text-outline">
                        {new Date(card.createdAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                      {card.price && (
                        <span className="text-[11px] font-black text-primary">₹{card.price}</span>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>

      {/* Variant Selection Modal for a specific product in selection mode */}
      <AnimatePresence>
        {variantPickerCard && (
          <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setVariantPickerCard(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 30 }}
              className="relative bg-white rounded-3xl p-5 w-full max-w-sm z-10 space-y-4 max-h-[85vh] flex flex-col"
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-on-surface">
                    Article {variantPickerCard.articleNumber || variantPickerCard.title}
                  </h3>
                  <button
                    onClick={() => setVariantPickerCard(null)}
                    className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface hover:bg-surface-container-high cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Select which photo(s) of this article to include in the share:
                </p>
              </div>

              <div className="overflow-y-auto space-y-2 py-1 flex-grow">
                {/* Main Photo */}
                {(() => {
                  const currentSet = selectedVariantsMap.get(variantPickerCard.id);
                  const isMainChecked = !!currentSet && currentSet.has(variantPickerCard.id);
                  return (
                    <div
                      onClick={() => toggleVariantSelection(variantPickerCard.id, variantPickerCard.id)}
                      className={`flex items-center gap-3 p-2.5 rounded-2xl border transition-all cursor-pointer ${
                        isMainChecked
                          ? "border-primary bg-primary/5"
                          : "border-outline-variant/40 hover:bg-slate-50"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-lg border-2 flex items-center justify-center ${
                          isMainChecked ? "bg-primary border-primary text-white" : "border-outline"
                        }`}
                      >
                        {isMainChecked && <Check size={12} strokeWidth={3} />}
                      </div>
                      <img
                        src={variantPickerCard.imageUrl}
                        alt="Main"
                        className="w-12 h-12 object-cover rounded-xl"
                      />
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-on-surface">Main Photo</span>
                        <span className="text-[10px] text-outline">Default catalog image</span>
                      </div>
                    </div>
                  );
                })()}

                {/* Variant Photos */}
                {(variantPickerCard.variants || []).map((v, idx) => {
                  const currentSet = selectedVariantsMap.get(variantPickerCard.id);
                  const isChecked = !!currentSet && currentSet.has(v.id);
                  return (
                    <div
                      key={v.id}
                      onClick={() => toggleVariantSelection(variantPickerCard.id, v.id)}
                      className={`flex items-center gap-3 p-2.5 rounded-2xl border transition-all cursor-pointer ${
                        isChecked
                          ? "border-primary bg-primary/5"
                          : "border-outline-variant/40 hover:bg-slate-50"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-lg border-2 flex items-center justify-center ${
                          isChecked ? "bg-primary border-primary text-white" : "border-outline"
                        }`}
                      >
                        {isChecked && <Check size={12} strokeWidth={3} />}
                      </div>
                      <img
                        src={v.imageUrl}
                        alt={`Variant ${idx + 1}`}
                        className="w-12 h-12 object-cover rounded-xl"
                      />
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-on-surface">Variant {idx + 1}</span>
                        <span className="text-[10px] text-outline">Alternate angle / color</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex gap-2 pt-2 border-t border-outline-variant/20">
                <button
                  onClick={() => selectAllVariantsForCard(variantPickerCard)}
                  className="flex-1 py-2 px-3 bg-surface-container hover:bg-surface-container-high rounded-xl text-xs font-bold text-on-surface cursor-pointer"
                >
                  Select All
                </button>
                <button
                  onClick={() => selectOnlyMainForCard(variantPickerCard)}
                  className="flex-1 py-2 px-3 bg-surface-container hover:bg-surface-container-high rounded-xl text-xs font-bold text-on-surface cursor-pointer"
                >
                  Only Main
                </button>
                <button
                  onClick={() => setVariantPickerCard(null)}
                  className="flex-1 py-2 px-3 bg-primary text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Batch Share Dialog (solves 10-image Chromium limit for 20+ images) */}
      <AnimatePresence>
        {batchShareOpen && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => (isMultiProcessing ? null : setBatchShareOpen(false))}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative bg-white rounded-3xl p-6 w-full max-w-sm z-10 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-on-surface">
                  Share {batchItems.length} Images
                </h3>
                <button
                  onClick={() => setBatchShareOpen(false)}
                  disabled={isMultiProcessing}
                  className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface hover:bg-surface-container-high cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="bg-amber-50 border border-amber-200/80 rounded-2xl p-3">
                <p className="text-[11px] font-semibold text-amber-900 leading-relaxed">
                  WhatsApp and Android restrict sharing to <strong>10 images per share</strong>. Tap each batch below to share smoothly:
                </p>
              </div>

              <div className="space-y-2 pt-1">
                {(() => {
                  const batchSize = 10;
                  const numBatches = Math.ceil(batchItems.length / batchSize);
                  const batchElements = [];
                  for (let i = 0; i < numBatches; i++) {
                    const startIdx = i * batchSize;
                    const endIdx = Math.min((i + 1) * batchSize, batchItems.length);
                    const currentBatch = batchItems.slice(startIdx, endIdx);
                    const isDone = batchProcessedIdx.has(i);

                    batchElements.push(
                      <button
                        key={i}
                        onClick={async () => {
                          setIsMultiProcessing(true);
                          try {
                            const ok = await executeShareBatch(currentBatch);
                            if (ok) {
                              setBatchProcessedIdx((prev) => new Set([...prev, i]));
                            }
                          } finally {
                            setIsMultiProcessing(false);
                          }
                        }}
                        disabled={isMultiProcessing}
                        className={`w-full py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-between cursor-pointer transition-all active:scale-98 ${
                          isDone
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-primary text-white hover:bg-primary-container shadow-sm"
                        }`}
                      >
                        <span>
                          {isDone ? "✓ " : ""}Batch {i + 1} (Images {startIdx + 1}–{endIdx})
                        </span>
                        <Share2 size={14} />
                      </button>
                    );
                  }
                  return batchElements;
                })()}
              </div>

              <div className="pt-2 border-t border-outline-variant/30 flex flex-col gap-2">
                <button
                  onClick={handleMultiDownload}
                  disabled={isMultiProcessing}
                  className="w-full py-2.5 rounded-xl bg-surface-container text-on-surface font-bold text-xs uppercase tracking-wider hover:bg-surface-container-high cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Download size={14} />
                  <span>Download All {batchItems.length} Images</span>
                </button>
                <button
                  onClick={() => {
                    setBatchShareOpen(false);
                    exitSelectionMode();
                  }}
                  className="w-full py-2 text-center text-xs font-semibold text-outline hover:text-on-surface cursor-pointer"
                >
                  Done / Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Multi-Select Floating Action Bar */}
      <AnimatePresence>
        {isSelectionMode && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 w-[90%] max-w-sm bg-slate-900 text-white rounded-[2rem] p-3 shadow-2xl z-[60] flex items-center justify-between border border-slate-700/50"
          >
            <div className="flex flex-col pl-3">
              <span className="text-sm font-bold">{totalSelectedImagesCount} Images</span>
              <span className="text-[10px] text-slate-400">
                ({selectedVariantsMap.size} Articles)
              </span>
            </div>
            <div className="flex gap-1.5">
              <button
                onClick={handleMultiDownload}
                disabled={totalSelectedImagesCount === 0 || isMultiProcessing}
                className="w-11 h-11 flex items-center justify-center rounded-2xl hover:bg-white/15 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                title="Download selected"
              >
                {isMultiProcessing ? (
                  <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <Download size={18} />
                )}
              </button>
              <button
                onClick={handleMultiShare}
                disabled={totalSelectedImagesCount === 0 || isMultiProcessing}
                className="w-11 h-11 flex items-center justify-center rounded-2xl hover:bg-white/15 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                title="Share selected"
              >
                {isMultiProcessing ? (
                  <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <Share2 size={18} />
                )}
              </button>
              {canDelete && (
                <button
                  onClick={() => setPendingMultiDelete(true)}
                  disabled={selectedVariantsMap.size === 0 || isMultiProcessing}
                  className="w-11 h-11 flex items-center justify-center rounded-2xl hover:bg-rose-500/20 text-rose-300 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  title="Delete selected"
                >
                  <Trash2 size={18} />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Multi-Delete confirmation */}
      <AnimatePresence>
        {pendingMultiDelete && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-5">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => (isMultiProcessing ? null : setPendingMultiDelete(false))}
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
              <h3 className="text-base font-black text-on-surface">
                Delete {selectedVariantsMap.size} articles?
              </h3>
              <p className="text-xs text-on-surface-variant mt-1.5 leading-relaxed">
                These articles and all their variants will be permanently removed. This cannot be undone.
              </p>
              <div className="flex gap-2.5 mt-5">
                <button
                  onClick={() => setPendingMultiDelete(false)}
                  disabled={isMultiProcessing}
                  className="flex-1 py-2.5 rounded-xl bg-surface-container text-on-surface font-bold text-xs uppercase tracking-wider hover:bg-surface-container-high cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmMultiDelete}
                  disabled={isMultiProcessing}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white font-bold text-xs uppercase tracking-wider hover:bg-rose-700 cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  {isMultiProcessing ? (
                    <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <Trash2 size={14} /> Delete
                    </>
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
