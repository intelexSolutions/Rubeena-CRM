// Loads the Google Identity Services (GIS) script once and resolves when ready.
let loadPromise: Promise<void> | null = null;

export const GOOGLE_CLIENT_ID: string =
  (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || "";

export function loadGoogleScript(): Promise<void> {
  if (loadPromise) return loadPromise;
  loadPromise = new Promise((resolve, reject) => {
    if ((window as any).google?.accounts?.id) return resolve();
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Google Sign-In."));
    document.head.appendChild(script);
  });
  return loadPromise;
}

// Minimal typing for the slice of the GIS API we use.
export interface GoogleIdApi {
  initialize(config: {
    client_id: string;
    callback: (res: { credential: string }) => void;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: Record<string, unknown>
  ): void;
}

export function getGoogleId(): GoogleIdApi | null {
  return (window as any).google?.accounts?.id || null;
}
