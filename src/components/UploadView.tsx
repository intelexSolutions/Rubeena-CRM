import React, { useState, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ArrowLeft, FolderOpen, Camera, Check, Trash2 } from "lucide-react";
import { CardItem, ViewName } from "../types";
import CameraCapture from "./CameraCapture";
import { compressImage, formatBytes } from "../lib/compress";
import { authedFetch } from "../lib/session";
import { useBackButton } from "../lib/useBackButton";

interface UploadViewProps {
  onAddCard: (card: CardItem) => void;
  onNavigate: (view: ViewName) => void;
}

export default function UploadView({ onAddCard, onNavigate }: UploadViewProps) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  // Form Fields
  const [description, setDescription] = useState("");
  const [articleNumber, setArticleNumber] = useState("");
  const [price, setPrice] = useState("");

  // Compression feedback + upload state
  const [compressionInfo, setCompressionInfo] = useState<{ original: number; compressed: number } | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Hardware/browser Back closes the camera instead of exiting the app.
  useBackButton(showCamera, () => setShowCamera(false));

  const resetForm = () => {
    setDescription("");
    setArticleNumber("");
    setPrice("");
    setPublishError(null);
  };

  const handleFileSelect = () => fileInputRef.current?.click();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };
  const handleDragLeave = () => setIsDragOver(false);
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  // Compress the chosen image (WhatsApp-style) before it is ever uploaded.
  const ingestImage = async (source: File | string, originalBytes: number) => {
    try {
      const result = await compressImage(source, { maxDim: 1600, quality: 0.8 });
      setImageSrc(result.dataUrl);
      setCompressionInfo({ original: originalBytes, compressed: result.bytes });
      resetForm();
    } catch (err) {
      console.error("Compression failed:", err);
      alert("Sorry, that image could not be processed. Please try another one.");
    }
  };

  const processFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      alert("Please upload a valid image file.");
      return;
    }
    ingestImage(file, file.size);
  };

  const handleCameraCapture = (base64Data: string) => {
    setShowCamera(false);
    const approxBytes = Math.floor(((base64Data.split(",")[1] || "").length * 3) / 4);
    ingestImage(base64Data, approxBytes);
  };

  const handlePublish = async () => {
    if (!imageSrc || !articleNumber.trim() || isPublishing) return;

    setIsPublishing(true);
    setPublishError(null);

    try {
      const mimeType = imageSrc.substring(imageSrc.indexOf(":") + 1, imageSrc.indexOf(";"));
      const base64Data = imageSrc.substring(imageSrc.indexOf(",") + 1);

      const response = await authedFetch("/api/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          articleNumber: articleNumber.trim(),
          price: price.trim(),
          mimeType,
          base64Data,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || "Upload failed. Please try again.");
      }

      const savedCard: CardItem = await response.json();
      // Render the new card from the image we already hold locally instead of
      // the server's /api/image URL. Right after upload that endpoint is a cold
      // serverless function fetching the BLOB from MySQL, so it can take a
      // couple of minutes to serve the first time — during which the <img>
      // would show broken. The local data URL displays instantly; a later full
      // reload picks the card back up from the server with its /api/image URL.
      onAddCard({ ...savedCard, imageUrl: imageSrc });

      setImageSrc(null);
      setCompressionInfo(null);
      resetForm();
      onNavigate("search");
    } catch (err: any) {
      console.error("Publish failed:", err);
      setPublishError(err.message || "Upload failed. Please try again.");
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div id="view-upload" className="flex-grow flex flex-col pb-24 w-full max-w-lg mx-auto">
      <AnimatePresence>
        {showCamera && (
          <CameraCapture onCapture={handleCameraCapture} onClose={() => setShowCamera(false)} />
        )}
      </AnimatePresence>

      <header className="sticky top-0 z-40 bg-surface/90 backdrop-blur-md w-full border-b border-outline-variant/10">
        <div className="flex items-center gap-3 px-4 h-16">
          <button
            onClick={() => onNavigate("home")}
            className="w-10 h-10 rounded-xl flex items-center justify-center bg-white border border-outline-variant/60 hover:bg-surface-container-high active:scale-95 transition-all cursor-pointer text-on-surface"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="flex flex-col">
            <span className="text-[10px] font-bold tracking-[0.2em] text-on-surface-variant uppercase">New Item</span>
            <h1 className="text-lg font-black tracking-tight text-on-surface">Upload Article</h1>
          </div>
        </div>
      </header>

      <main className="p-5 flex-grow flex flex-col justify-center">
        {!imageSrc ? (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6 w-full max-w-sm mx-auto"
          >
            <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />

            <button
              onClick={handleFileSelect}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`w-full h-40 bg-white rounded-[2rem] flex flex-col items-center justify-center gap-3 hover:bg-slate-100 transition-all active:scale-98 shadow-xs border border-outline-variant/60 duration-200 cursor-pointer ${
                isDragOver ? "border-dashed border-primary bg-primary/5" : ""
              }`}
            >
              <div className="w-12 h-12 bg-amber-100 text-amber-500 rounded-2xl flex items-center justify-center shadow-sm">
                <FolderOpen size={24} strokeWidth={2.5} />
              </div>
              <div className="text-center px-4">
                <span className="font-black text-base text-on-surface tracking-tight block">Upload from Gallery</span>
                <p className="text-xs text-on-surface-variant leading-relaxed mt-1 px-3">
                  Select or drag a photo from your device
                </p>
              </div>
            </button>

            <div className="flex items-center gap-3">
              <div className="flex-grow h-[1px] bg-outline-variant/60"></div>
              <span className="text-[10px] font-bold text-outline tracking-wider uppercase">OR</span>
              <div className="flex-grow h-[1px] bg-outline-variant/60"></div>
            </div>

            <button
              onClick={() => setShowCamera(true)}
              className="w-full h-40 bg-white rounded-[2rem] flex flex-col items-center justify-center gap-3 hover:bg-slate-100 border border-outline-variant/60 shadow-xs transition-all active:scale-98 duration-200 cursor-pointer"
            >
              <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center shadow-sm">
                <Camera size={24} strokeWidth={2.5} />
              </div>
              <div className="text-center px-4">
                <span className="font-black text-base text-on-surface tracking-tight block">Take a Photo</span>
                <p className="text-xs text-on-surface-variant leading-relaxed mt-1 px-3">
                  Capture the article with your camera
                </p>
              </div>
            </button>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-sm mx-auto space-y-6"
          >
            {/* Thumbnail */}
            <div className="relative rounded-2xl overflow-hidden shadow-md aspect-video border border-outline-variant/20 bg-black">
              <img src={imageSrc} alt="Upload preview" className="w-full h-full object-cover" />
              <button
                onClick={() => { setImageSrc(null); setCompressionInfo(null); }}
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 text-white hover:bg-black/80 flex items-center justify-center cursor-pointer transition-all active:scale-95 shadow-sm"
                title="Discard Image"
              >
                <Trash2 size={14} />
              </button>
            </div>

            {/* Compression badge */}
            {compressionInfo && (
              <div className="flex items-center justify-center gap-2 text-[11px] font-semibold text-on-surface-variant -mt-2">
                <span className="line-through opacity-60">{formatBytes(compressionInfo.original)}</span>
                <span className="text-primary">→</span>
                <span className="text-emerald-600 font-bold">{formatBytes(compressionInfo.compressed)}</span>
                <span className="opacity-60">optimized for upload</span>
              </div>
            )}

            {/* Details form */}
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-surface-container-lowest border border-outline-variant/30 p-5 rounded-2xl shadow-xs space-y-4"
            >
              <div className="space-y-1">
                <label className="block text-[10px] uppercase font-bold text-outline tracking-wider">Article Number</label>
                <input
                  type="text"
                  inputMode="text"
                  value={articleNumber}
                  onChange={(e) => setArticleNumber(e.target.value)}
                  placeholder="e.g. 011 or A102"
                  autoFocus
                  className="w-full px-3 py-2.5 bg-surface-container-low border border-outline-variant/50 rounded-xl text-sm font-bold focus:outline-none focus:ring-1 focus:ring-primary text-on-surface tracking-widest"
                />
                <p className="text-[10px] text-outline pt-0.5">Must be unique — used to search this article later.</p>
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] uppercase font-bold text-outline tracking-wider">
                  Price <span className="text-outline/60 normal-case font-medium">(optional)</span>
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-sm font-bold text-on-surface-variant/60">₹</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="e.g. 499"
                    className="w-full pl-7 pr-3 py-2.5 bg-surface-container-low border border-outline-variant/50 rounded-xl text-sm font-bold focus:outline-none focus:ring-1 focus:ring-primary text-on-surface tracking-widest"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] uppercase font-bold text-outline tracking-wider">
                  Description <span className="text-outline/60 normal-case font-medium">(optional)</span>
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  placeholder="Any notes about this article…"
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/50 rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-primary text-on-surface resize-none leading-relaxed"
                />
              </div>

              {publishError && (
                <p className="text-[11px] font-semibold text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                  {publishError}
                </p>
              )}

              <button
                onClick={handlePublish}
                disabled={!articleNumber.trim() || isPublishing}
                className="w-full bg-primary text-white py-3 rounded-xl font-bold text-xs uppercase tracking-wider hover:bg-primary-container transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:scale-100 flex items-center justify-center gap-1.5 shadow-md"
              >
                {isPublishing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    <span>Saving to Database…</span>
                  </>
                ) : (
                  <>
                    <Check size={14} strokeWidth={2.5} />
                    <span>Publish to Feed</span>
                  </>
                )}
              </button>
            </motion.div>
          </motion.div>
        )}
      </main>
    </div>
  );
}

