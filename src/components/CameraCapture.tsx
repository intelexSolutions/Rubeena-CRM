import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, X, RefreshCw, AlertTriangle, Sparkles } from "lucide-react";
import { motion } from "motion/react";

interface CameraCaptureProps {
  onCapture: (base64Image: string) => void;
  onClose: () => void;
}

export default function CameraCapture({ onCapture, onClose }: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [permissionState, setPermissionState] = useState<"pending" | "granted" | "denied">("pending");
  const [errorMessage, setErrorMessage] = useState("");
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");

  // Start the video stream
  const startCamera = async () => {
    // Stop any existing stream
    stopCamera();

    try {
      setPermissionState("pending");
      const constraints = {
        video: {
          facingMode: facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      // Move to "granted" so the <video> element renders; the effect below
      // then attaches the stream. (Attaching here fails because the video
      // element isn't mounted yet while state is still "pending".)
      setPermissionState("granted");
    } catch (err: any) {
      console.error("Camera access error:", err);
      setPermissionState("denied");
      setErrorMessage(
        err.name === "NotAllowedError" || err.name === "PermissionDeniedError"
          ? "Permission to access the camera was denied. Please allow camera access in your browser settings."
          : "Could not find or access the device camera. Ensure no other application is using it."
      );
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
    };
  }, [facingMode]);

  // Once the video element is mounted (permission granted), attach the stream.
  useEffect(() => {
    if (permissionState === "granted" && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [permissionState]);

  // Capture current frame as base64 JPEG
  const handleCapture = () => {
    if (!videoRef.current || permissionState !== "granted") return;

    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    
    // Set matching canvas size
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    const ctx = canvas.getContext("2d");
    if (ctx) {
      // Mirror image if using front camera
      if (facingMode === "user") {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
      onCapture(dataUrl);
      stopCamera();
    }
  };

  // Flip camera toggle
  const toggleCamera = () => {
    setFacingMode((prev) => (prev === "user" ? "environment" : "user"));
  };

  return createPortal(
    <div
      className="fixed inset-0 bg-black z-[100] flex flex-col justify-between p-6"
      style={{
        paddingTop: "max(1.5rem, env(safe-area-inset-top))",
        paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
      }}
    >
      {/* Top Controls */}
      <div className="flex items-center justify-between z-10">
        <div className="flex items-center gap-2 text-white">
          <Camera size={18} className="text-primary-container" />
          <span className="text-xs font-bold uppercase tracking-widest">Live Viewfinder</span>
        </div>
        <button
          onClick={() => {
            stopCamera();
            onClose();
          }}
          className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer"
        >
          <X size={20} />
        </button>
      </div>

      {/* Main Stream Area */}
      <div className="flex-grow flex items-center justify-center relative my-4 overflow-hidden rounded-3xl bg-neutral-900 border border-white/5 shadow-inner">
        {permissionState === "pending" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-neutral-400 gap-3">
            <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-semibold uppercase tracking-wider">Accessing Camera...</p>
          </div>
        )}

        {permissionState === "denied" && (
          <div className="absolute inset-0 p-6 flex flex-col items-center justify-center text-center text-neutral-300 gap-4 max-w-sm mx-auto">
            <div className="w-14 h-14 bg-rose-500/10 text-rose-500 rounded-full flex items-center justify-center">
              <AlertTriangle size={28} />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white">Camera Access Failed</h3>
              <p className="text-xs text-neutral-400 leading-relaxed mt-2">{errorMessage}</p>
            </div>
            <button
              onClick={startCamera}
              className="px-5 py-2.5 bg-primary text-white font-bold text-xs rounded-xl uppercase tracking-wider hover:bg-primary-container transition-all cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        )}

        {permissionState === "granted" && (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${facingMode === "user" ? "scale-x-[-1]" : ""}`}
            />
            
            {/* Viewfinder Gridlines Overlay */}
            <div className="absolute inset-0 pointer-events-none border border-white/10 flex flex-col justify-between p-4">
              <div className="flex justify-between">
                <div className="w-4 h-4 border-t border-l border-white/50" />
                <div className="w-4 h-4 border-t border-r border-white/50" />
              </div>

              {/* Grid guide */}
              <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-30">
                <div className="border-r border-b border-dashed border-white/30" />
                <div className="border-r border-b border-dashed border-white/30" />
                <div className="border-b border-dashed border-white/30" />
                <div className="border-r border-b border-dashed border-white/30" />
                <div className="border-r border-b border-dashed border-white/30" />
                <div className="border-b border-dashed border-white/30" />
                <div className="border-r border-dashed border-white/30" />
                <div className="border-r border-dashed border-white/30" />
                <div className="border-dashed border-white/30" />
              </div>

              <div className="flex justify-between">
                <div className="w-4 h-4 border-b border-l border-white/50" />
                <div className="w-4 h-4 border-b border-r border-white/50" />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="flex items-center justify-around z-10 py-2">
        {/* Flip button */}
        <button
          onClick={toggleCamera}
          disabled={permissionState !== "granted"}
          className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer disabled:opacity-50"
          title="Flip Camera"
        >
          <RefreshCw size={20} />
        </button>

        {/* Shutter button */}
        <button
          onClick={handleCapture}
          disabled={permissionState !== "granted"}
          className="w-20 h-20 rounded-full border-4 border-white flex items-center justify-center p-1 hover:scale-105 duration-150 cursor-pointer transition-transform disabled:opacity-50 disabled:scale-100"
        >
          <div className="w-full h-full bg-white rounded-full flex items-center justify-center text-primary-container">
            <Sparkles size={24} className="animate-pulse" />
          </div>
        </button>

        {/* Dummy placeholder for spacing symmetry */}
        <div className="w-12 h-12" />
      </div>
    </div>,
    document.body
  );
}
