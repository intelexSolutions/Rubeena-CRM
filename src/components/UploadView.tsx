import React, { useState, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ArrowLeft, FolderOpen, Camera, Check, Trash2, X, Plus } from "lucide-react";
import { CardItem, ViewName } from "../types";
import CameraCapture from "./CameraCapture";
import { compressImage, formatBytes } from "../lib/compress";
import { authedFetch } from "../lib/session";
import { useBackButton } from "../lib/useBackButton";

interface UploadViewProps {
  onAddCard: (card: CardItem) => void;
  onNavigate: (view: ViewName) => void;
}

interface VariantDraft {
  id: string;
  dataUrl: string;
  mimeType: string;
  base64Data: string;
  originalBytes: number;
  compressedBytes: number;
}

export default function UploadView({ onAddCard, onNavigate }: UploadViewProps) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<"main" | "variant">("main");
  const [isDragOver, setIsDragOver] = useState(false);

  // Form Fields
  const [description, setDescription] = useState("");
  const [articleNumber, setArticleNumber] = useState("");
  const [price, setPrice] = useState("");

  // Variants state (optional multiple images)
  const [variants, setVariants] = useState<VariantDraft[]>([]);

  // Compression feedback + upload state
  const [compressionInfo, setCompressionInfo] = useState<{ original: number; compressed: number } | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const variantFileInputRef = useRef<HTMLInputElement | null>(null);

  // Hardware/browser Back closes the camera instead of exiting the app.
  useBackButton(showCamera, () => setShowCamera(false));

  const resetForm = () => {
    setDescription("");
    setArticleNumber("");
    setPrice("");
    setVariants([]);
    setPublishError(null);
  };

  const handleFileSelect = () => {
    setCameraTarget("main");
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    if (e.target) e.target.value = "";
  };

  const handleVariantFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file && file.type.startsWith("image/")) {
        try {
          const result = await compressImage(file, { maxDim: 1600, quality: 0.8 });
          const mimeType = result.dataUrl.substring(result.dataUrl.indexOf(":") + 1, result.dataUrl.indexOf(";"));
          const base64Data = result.dataUrl.substring(result.dataUrl.indexOf(",") + 1);
          setVariants((prev) => [
            ...prev,
            {
              id: `v-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
              dataUrl: result.dataUrl,
              mimeType,
              base64Data,
              originalBytes: file.size,
              compressedBytes: result.bytes,
            },
          ]);
        } catch (err) {
          console.error("Variant compression failed:", err);
        }
      }
    }
    if (e.target) e.target.value = "";
  };

  const removeVariant = (id: string) => {
    setVariants((prev) => prev.filter((v) => v.id !== id));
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

  const handleCameraCapture = async (base64Data: string) => {
    setShowCamera(false);
    const approxBytes = Math.floor(((base64Data.split(",")[1] || "").length * 3) / 4);
    if (cameraTarget === "variant") {
      try {
        const result = await compressImage(base64Data, { maxDim: 1600, quality: 0.8 });
        const mimeType = result.dataUrl.substring(result.dataUrl.indexOf(":") + 1, result.dataUrl.indexOf(";"));
        const b64 = result.dataUrl.substring(result.dataUrl.indexOf(",") + 1);
        setVariants((prev) => [
          ...prev,
          {
            id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            dataUrl: result.dataUrl,
            mimeType,
            base64Data: b64,
            originalBytes: approxBytes,
            compressedBytes: result.bytes,
          },
        ]);
      } catch (err) {
        console.error("Variant camera capture failed:", err);
      }
    } else {
      ingestImage(base64Data, approxBytes);
    }
  };

  const handlePublish = async () => {
    if (!imageSrc || !articleNumber.trim() || isPublishing) return;

    setIsPublishing(true);
    setPublishError(null);

    try {
      const mimeType = imageSrc.substring(imageSrc.indexOf(":") + 1, imageSrc.indexOf(";"));
      const base64Data = imageSrc.substring(imageSrc.indexOf(",") + 1);

      const payloadVariants = variants.map((v) => ({
        mimeType: v.mimeType,
        base64Data: v.base64Data,
      }));

      const response = await authedFetch("/api/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          articleNumber: articleNumber.trim(),
          price: price.trim(),
          mimeType,
          base64Data,
          variants: payloadVariants,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || "Upload failed. Please try again.");
      }

      const savedCard: CardItem = await response.json();
      const localVariants = (savedCard.variants || []).map((v, idx) => ({
        ...v,
        imageUrl: variants[idx]?.dataUrl || v.imageUrl,
      }));

      onAddCard({ ...savedCard, imageUrl: imageSrc, variants: localVariants });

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

            {/* Hidden file input for variants */}
            <input
              type="file"
              ref={variantFileInputRef}
              onChange={handleVariantFileChange}
              accept="image/*"
              multiple
              className="hidden"
            />

            {/* Variants Section */}
            <div className="bg-surface-container-lowest border border-outline-variant/30 p-4 rounded-2xl shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-outline tracking-wider block">
                    Product Variants {variants.length > 0 ? `(${variants.length})` : "(Optional)"}
                  </span>
                  <span className="text-xs text-on-surface-variant font-medium">
                    Add extra colors, angles, or styles
                  </span>
                </div>
              </div>

              {/* Variant Thumbnails Grid */}
              {variants.length > 0 && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {variants.map((v, idx) => (
                    <div
                      key={v.id}
                      className="relative aspect-square rounded-xl overflow-hidden border border-outline-variant/30 group bg-black"
                    >
                      <img src={v.dataUrl} alt={`Variant ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removeVariant(v.id)}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-rose-600 transition-colors shadow-sm cursor-pointer"
                        title="Remove variant"
                      >
                        <X size={12} />
                      </button>
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-black/60 text-white text-[9px] font-bold">
                        V{idx + 1}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Action buttons to add variant */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => variantFileInputRef.current?.click()}
                  className="flex-1 py-2 px-3 bg-surface-container-low hover:bg-surface-container border border-outline-variant/40 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold text-on-surface transition-all active:scale-98 cursor-pointer"
                >
                  <FolderOpen size={14} className="text-amber-500" />
                  <span>+ Add Variant</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCameraTarget("variant");
                    setShowCamera(true);
                  }}
                  className="flex-1 py-2 px-3 bg-surface-container-low hover:bg-surface-container border border-outline-variant/40 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold text-on-surface transition-all active:scale-98 cursor-pointer"
                >
                  <Camera size={14} className="text-emerald-600" />
                  <span>+ Camera</span>
                </button>
              </div>
            </div>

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

