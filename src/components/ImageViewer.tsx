import React, { useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { X, ZoomIn, ZoomOut, ChevronLeft, ChevronRight } from "lucide-react";
import { useBackButton } from "../lib/useBackButton";

export interface ViewerImage {
  src: string;
  caption?: string;
}

interface ImageViewerProps {
  src?: string;
  images?: ViewerImage[];
  initialIndex?: number;
  caption?: string;
  onClose: () => void;
}

// Full-screen image viewer, portaled above everything (incl. the navbar).
// Tap the backdrop or the close button to dismiss; tap the image to zoom.
// Supports multi-image browsing (variants) with prev/next arrows and indicators.
export default function ImageViewer({ src, images, initialIndex = 0, caption, onClose }: ImageViewerProps) {
  const [zoomed, setZoomed] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);

  // Normalize image list
  const allImages: ViewerImage[] = images && images.length > 0 
    ? images 
    : src 
      ? [{ src, caption }] 
      : [];

  const current = allImages[currentIndex] || { src: src || "", caption };

  // Hardware/browser Back closes the viewer instead of leaving the page.
  useBackButton(true, onClose);

  const prevImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setZoomed(false);
    setCurrentIndex((i) => (i > 0 ? i - 1 : allImages.length - 1));
  };

  const nextImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setZoomed(false);
    setCurrentIndex((i) => (i < allImages.length - 1 ? i + 1 : 0));
  };

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] bg-black/95 flex flex-col"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 h-14 flex-shrink-0 z-20">
        <div className="flex items-center gap-2 max-w-[70%]">
          <span className="text-xs font-bold uppercase tracking-widest text-white/80 truncate">
            {current.caption || caption}
          </span>
          {allImages.length > 1 && (
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-white/70">
              {currentIndex + 1} / {allImages.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setZoomed((z) => !z)}
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer"
            title={zoomed ? "Fit to screen" : "Zoom in"}
          >
            {zoomed ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
          </button>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer"
            title="Close"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* Image area */}
      <div
        onClick={onClose}
        className="relative flex-grow overflow-auto flex items-center justify-center p-2"
      >
        {allImages.length > 1 && (
          <>
            <button
              onClick={prevImage}
              className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center cursor-pointer active:scale-95 transition-all shadow-lg"
              title="Previous Image"
            >
              <ChevronLeft size={24} />
            </button>
            <button
              onClick={nextImage}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center cursor-pointer active:scale-95 transition-all shadow-lg"
              title="Next Image"
            >
              <ChevronRight size={24} />
            </button>
          </>
        )}

        <img
          src={current.src}
          alt={current.caption || "Article image"}
          onClick={(e) => {
            e.stopPropagation();
            setZoomed((z) => !z);
          }}
          referrerPolicy="no-referrer"
          className={`transition-transform duration-200 select-none ${
            zoomed
              ? "max-w-none w-auto h-auto scale-100 cursor-zoom-out"
              : "max-w-full max-h-full object-contain cursor-zoom-in"
          }`}
          style={zoomed ? { width: "180%" } : undefined}
        />
      </div>

      {/* Bottom thumbnails if multiple images */}
      {allImages.length > 1 && (
        <div className="flex items-center justify-center gap-2 p-3 bg-black/40 backdrop-blur-xs flex-shrink-0 z-20">
          {allImages.map((img, idx) => (
            <button
              key={idx}
              onClick={(e) => {
                e.stopPropagation();
                setZoomed(false);
                setCurrentIndex(idx);
              }}
              className={`w-10 h-10 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                idx === currentIndex ? "border-primary scale-105" : "border-white/20 opacity-60 hover:opacity-100"
              }`}
            >
              <img src={img.src} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </motion.div>,
    document.body
  );
}
