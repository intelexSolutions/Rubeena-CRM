import React, { useState, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ArrowLeft, UploadCloud, Camera, Sparkles, Folder, Check, Trash2 } from "lucide-react";
import { CardItem, ViewName } from "../types";
import CameraCapture from "./CameraCapture";
import { compressImage, formatBytes } from "../lib/compress";
import { authedFetch } from "../lib/session";

interface UploadViewProps {
  onAddCard: (card: CardItem) => void;
  onNavigate: (view: ViewName) => void;
}

const LOADING_STEPS = [
  "Connecting to Lumina GenAI Engine...",
  "Analyzing image composition & texture...",
  "Detecting color palette & atmospheric mood...",
  "Synthesizing poetic asset title...",
  "Determining correct design system categories...",
];

export default function UploadView({ onAddCard, onNavigate }: UploadViewProps) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [loadingStepIdx, setLoadingStepIdx] = useState(0);
  const [showCamera, setShowCamera] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  // Form Fields
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<"Architecture" | "Nature" | "Landscape" | "Other">("Architecture");
  const [description, setDescription] = useState("");
  const [articleNumber, setArticleNumber] = useState("");
  const [isAnalyzed, setIsAnalyzed] = useState(false);

  // Compression feedback + upload state
  const [compressionInfo, setCompressionInfo] = useState<{ original: number; compressed: number } | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Reset form fields for a freshly chosen image
  const resetFormForNewImage = () => {
    setIsAnalyzed(false);
    setTitle("");
    setDescription("");
    setArticleNumber("");
    setPublishError(null);
  };

  // Trigger file upload selector
  const handleFileSelect = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  // Drag and drop support
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  // Compress the chosen image (WhatsApp-style) before it is ever uploaded.
  const ingestImage = async (source: File | string, originalBytes: number) => {
    try {
      const result = await compressImage(source, { maxDim: 1600, quality: 0.8 });
      setImageSrc(result.dataUrl);
      setCompressionInfo({ original: originalBytes, compressed: result.bytes });
      resetFormForNewImage();
    } catch (err) {
      console.error("Compression failed:", err);
      alert("Sorry, that image could not be processed. Please try another one.");
    }
  };

  // Handle an uploaded file
  const processFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      alert("Please upload a valid image file.");
      return;
    }
    ingestImage(file, file.size);
  };

  // Capture image from camera component (comes in as a data URL)
  const handleCameraCapture = (base64Data: string) => {
    setShowCamera(false);
    const approxBytes = Math.floor(((base64Data.split(",")[1] || "").length * 3) / 4);
    ingestImage(base64Data, approxBytes);
  };

  // Trigger server-side Gemini API analysis
  const runGeminiAnalysis = async () => {
    if (!imageSrc) return;
    
    setIsAnalyzing(true);
    setLoadingStepIdx(0);

    // Dynamic loading text step-advancer
    const loadingInterval = setInterval(() => {
      setLoadingStepIdx((prev) => (prev < LOADING_STEPS.length - 1 ? prev + 1 : prev));
    }, 1800);

    try {
      // Extract clean base64 data and mime type
      const mimeType = imageSrc.substring(imageSrc.indexOf(":") + 1, imageSrc.indexOf(";"));
      const base64Data = imageSrc.substring(imageSrc.indexOf(",") + 1);

      const response = await fetch("/api/analyze-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mimeType, base64Data }),
      });

      if (!response.ok) {
        throw new Error("Failed to analyze image");
      }

      const result = await response.json();
      
      // Pre-fill generated fields
      setTitle(result.title || "Untitled Creation");
      setCategory(result.category || "Architecture");
      setDescription(result.description || "A gorgeous visual asset.");
      setIsAnalyzed(true);
    } catch (err) {
      console.error(err);
      // Fallback details if server fails
      setTitle("Custom Workspace Asset");
      setCategory("Architecture");
      setDescription("A beautifully captured workspace asset, uploaded and saved locally in your DesignApp system.");
      setIsAnalyzed(true);
    } finally {
      clearInterval(loadingInterval);
      setIsAnalyzing(false);
    }
  };

  const handlePublish = async () => {
    if (!imageSrc || !title.trim() || !description.trim() || isPublishing) return;

    setIsPublishing(true);
    setPublishError(null);

    try {
      // Normalize a numeric article code to 3 digits (e.g. "5" -> "005")
      const rawArticle = articleNumber.trim();
      const normalizedArticle = /^\d+$/.test(rawArticle) ? rawArticle.padStart(3, "0") : rawArticle;

      const mimeType = imageSrc.substring(imageSrc.indexOf(":") + 1, imageSrc.indexOf(";"));
      const base64Data = imageSrc.substring(imageSrc.indexOf(",") + 1);

      const response = await authedFetch("/api/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category,
          description: description.trim(),
          articleNumber: normalizedArticle || undefined,
          mimeType,
          base64Data,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || "Upload failed. Please try again.");
      }

      const savedCard: CardItem = await response.json();
      onAddCard(savedCard);

      // Reset upload form
      setImageSrc(null);
      setCompressionInfo(null);
      resetFormForNewImage();

      // Redirect to Explore tab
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
      {/* Dynamic Full Screen Camera Overlays */}
      <AnimatePresence>
        {showCamera && (
          <CameraCapture
            onCapture={handleCameraCapture}
            onClose={() => setShowCamera(false)}
          />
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
            <span className="text-[10px] font-bold tracking-[0.2em] text-on-surface-variant uppercase">Ingestion Unit</span>
            <h1 className="text-lg font-black tracking-tight text-on-surface">Upload Creation</h1>
          </div>
        </div>
      </header>

      <main className="p-5 flex-grow flex flex-col justify-center">
        {!imageSrc ? (
          /* Upload Launcher Screen matching Mock */
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6 w-full max-w-sm mx-auto"
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/*"
              className="hidden"
            />

            {/* Main Drag-Drop Button Card */}
            <button
              onClick={handleFileSelect}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`w-full aspect-[4/3] bg-white rounded-[2rem] flex flex-col items-center justify-center gap-4 hover:bg-slate-100 transition-all active:scale-98 shadow-xs border border-outline-variant/60 duration-200 cursor-pointer ${
                isDragOver ? "border-dashed border-primary bg-primary/5" : ""
              }`}
            >
              <div className="w-12 h-12 bg-primary text-white rounded-2xl flex items-center justify-center shadow-md">
                <UploadCloud size={24} strokeWidth={2.5} />
              </div>
              <div className="text-center px-4">
                <span className="font-black text-base text-on-surface tracking-tight block">
                  Upload from Folder
                </span>
                <p className="text-xs text-on-surface-variant leading-relaxed mt-1.5 px-3">
                  Select or drag high-resolution creative assets from your device
                </p>
              </div>
            </button>

            {/* Material Divider */}
            <div className="flex items-center gap-3">
              <div className="flex-grow h-[1px] bg-outline-variant/60"></div>
              <span className="text-[10px] font-bold text-outline tracking-wider uppercase">OR</span>
              <div className="flex-grow h-[1px] bg-outline-variant/60"></div>
            </div>

            {/* Take photo secondary launcher button */}
            <button
              onClick={() => setShowCamera(true)}
              className="w-full py-4 bg-white border border-outline-variant/60 hover:border-primary hover:bg-slate-50 rounded-[1.5rem] flex items-center justify-center gap-2.5 transition-all active:scale-95 duration-150 cursor-pointer"
            >
              <Camera size={18} className="text-primary" />
              <span className="font-bold text-xs text-on-surface uppercase tracking-wider">Take a Photo</span>
            </button>
          </motion.div>
        ) : (
          /* Preview and AI categorization form */
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-sm mx-auto space-y-6"
          >
            {/* Thumbnail Box */}
            <div className="relative rounded-2xl overflow-hidden shadow-md aspect-video border border-outline-variant/20 bg-black">
              <img
                src={imageSrc}
                alt="Upload preview"
                className="w-full h-full object-cover"
              />
              <button
                onClick={() => { setImageSrc(null); setCompressionInfo(null); }}
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 text-white hover:bg-black/80 flex items-center justify-center cursor-pointer transition-all active:scale-95 shadow-sm"
                title="Discard Image"
              >
                <Trash2 size={14} />
              </button>
            </div>

            {/* Compression result badge */}
            {compressionInfo && (
              <div className="flex items-center justify-center gap-2 text-[11px] font-semibold text-on-surface-variant -mt-2">
                <span className="line-through opacity-60">{formatBytes(compressionInfo.original)}</span>
                <span className="text-primary">→</span>
                <span className="text-emerald-600 font-bold">{formatBytes(compressionInfo.compressed)}</span>
                <span className="opacity-60">optimized for upload</span>
              </div>
            )}

            {/* AI Action Trigger or Loader */}
            <AnimatePresence mode="wait">
              {isAnalyzing ? (
                /* Poetic AI Loader */
                <motion.div
                  key="ai-loader"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="bg-primary/5 border border-primary/20 p-5 rounded-2xl flex flex-col items-center justify-center text-center space-y-4"
                >
                  <div className="relative w-12 h-12 flex items-center justify-center">
                    <div className="absolute inset-0 border-3 border-primary/20 border-t-primary rounded-full animate-spin" />
                    <Sparkles className="text-primary animate-pulse" size={20} />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-primary flex items-center justify-center gap-1.5">
                      Analyzing with Gemini AI
                    </h4>
                    <p className="text-xs text-on-surface-variant font-medium min-h-[36px] px-4">
                      {LOADING_STEPS[loadingStepIdx]}
                    </p>
                  </div>
                </motion.div>
              ) : !isAnalyzed ? (
                /* Analyze Booster Action Panel */
                <motion.div
                  key="ai-booster"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="bg-primary/5 border border-primary/20 p-5 rounded-2xl text-center space-y-4"
                >
                  <div className="w-12 h-12 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto">
                    <Sparkles size={22} className="animate-pulse" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-on-surface">Auto-Categorize with AI</h4>
                    <p className="text-xs text-on-surface-variant mt-1.5 leading-relaxed px-2">
                      Let Gemini analyze your image, write a beautiful caption, and organize it under standard design folders.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={runGeminiAnalysis}
                      className="flex-grow bg-primary text-white font-bold text-xs uppercase tracking-wider py-3 rounded-xl flex items-center justify-center gap-1.5 shadow-md hover:bg-primary-container transition-all cursor-pointer active:scale-95"
                    >
                      <Sparkles size={14} />
                      <span>Analyze Asset</span>
                    </button>
                    <button
                      onClick={() => setIsAnalyzed(true)}
                      className="px-4 py-3 bg-surface-container hover:bg-surface-container-high rounded-xl text-on-secondary-container font-bold text-xs uppercase tracking-wider cursor-pointer"
                    >
                      Manual
                    </button>
                  </div>
                </motion.div>
              ) : (
                /* Fully Populated Form Fields */
                <motion.div
                  key="form-fields"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-surface-container-lowest border border-outline-variant/30 p-5 rounded-2xl shadow-xs space-y-4"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-primary bg-primary/10 px-3 py-1 rounded-full w-fit">
                    <Sparkles size={12} />
                    <span>Gemini Generated</span>
                  </div>

                  {/* Title */}
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase font-bold text-outline tracking-wider">Asset Title</label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Modernist Arch"
                      className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/50 rounded-xl text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-primary text-on-surface"
                    />
                  </div>

                  {/* Article Number */}
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase font-bold text-outline tracking-wider">Article Number</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={articleNumber}
                      onChange={(e) => setArticleNumber(e.target.value)}
                      placeholder="e.g. 004 (used for search)"
                      className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/50 rounded-xl text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-primary text-on-surface tracking-widest"
                    />
                  </div>

                  {/* Category Selection */}
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase font-bold text-outline tracking-wider">Design Category</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as any)}
                      className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/50 rounded-xl text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-primary text-on-surface"
                    >
                      <option value="Architecture">Architecture</option>
                      <option value="Nature">Nature</option>
                      <option value="Landscape">Landscape</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  {/* Description */}
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase font-bold text-outline tracking-wider">Description</label>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      rows={3}
                      placeholder="Describe this masterpiece..."
                      className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/50 rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-primary text-on-surface resize-none leading-relaxed"
                    />
                  </div>

                  {/* Upload error message */}
                  {publishError && (
                    <p className="text-[11px] font-semibold text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                      {publishError}
                    </p>
                  )}

                  {/* Final Publish buttons */}
                  <div className="flex gap-2.5 pt-2">
                    <button
                      onClick={handlePublish}
                      disabled={!title.trim() || !description.trim() || isPublishing}
                      className="flex-grow bg-primary text-white py-3 rounded-xl font-bold text-xs uppercase tracking-wider hover:bg-primary-container transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:scale-100 flex items-center justify-center gap-1.5 shadow-md"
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
                    <button
                      onClick={runGeminiAnalysis}
                      className="p-3 bg-surface-container hover:bg-surface-container-high rounded-xl text-primary flex items-center justify-center cursor-pointer transition-all active:scale-95"
                      title="Re-analyze image"
                    >
                      <Sparkles size={15} />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </main>
    </div>
  );
}
