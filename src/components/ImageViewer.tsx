import { useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { X, ZoomIn, ZoomOut } from "lucide-react";
import { useBackButton } from "../lib/useBackButton";

interface ImageViewerProps {
  src: string;
  caption?: string;
  onClose: () => void;
}

// Full-screen image viewer, portaled above everything (incl. the navbar).
// Tap the backdrop or the close button to dismiss; tap the image to zoom.
export default function ImageViewer({ src, caption, onClose }: ImageViewerProps) {
  const [zoomed, setZoomed] = useState(false);

  // Hardware/browser Back closes the viewer instead of leaving the page.
  useBackButton(true, onClose);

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
      <div className="flex items-center justify-between px-4 h-14 flex-shrink-0">
        <span className="text-xs font-bold uppercase tracking-widest text-white/80 truncate">
          {caption}
        </span>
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
        className="flex-grow overflow-auto flex items-center justify-center p-2"
      >
        <img
          src={src}
          alt={caption || "Article image"}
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
    </motion.div>,
    document.body
  );
}
