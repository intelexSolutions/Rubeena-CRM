import React from "react";
import { motion } from "motion/react";
import { Home, Search, PlusCircle, LayoutGrid } from "lucide-react";
import { ViewName } from "../types";

interface NavbarProps {
  currentView: ViewName;
  onNavigate: (view: ViewName) => void;
}

export default function Navbar({ currentView, onNavigate }: NavbarProps) {
  const tabs = [
    { id: "home", label: "Home", icon: Home },
    { id: "gallery", label: "All", icon: LayoutGrid },
    { id: "search", label: "Search", icon: Search },
    { id: "upload", label: "Upload", icon: PlusCircle },
  ] as const;

  return (
    <nav className="fixed bottom-0 left-0 w-full z-50 flex justify-around items-center h-20 px-2 sm:px-4 pb-safe bg-surface-container shadow-[0px_-4px_12px_rgba(0,0,0,0.05)] rounded-t-2xl border-t border-outline-variant/20">
      {tabs.map((tab) => {
        const isActive = currentView === tab.id;
        const Icon = tab.icon;

        return (
          <button
            key={tab.id}
            onClick={() => onNavigate(tab.id)}
            className="relative flex flex-col items-center justify-center p-2 rounded-full cursor-pointer transition-all active:scale-95 duration-100"
          >
            {isActive ? (
              <motion.div
                layoutId="nav-pill"
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                className="flex items-center gap-1.5 bg-primary-container text-white px-3.5 sm:px-5 py-2.5 rounded-full shadow-md"
              >
                <Icon size={18} strokeWidth={2.5} />
                <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider">{tab.label}</span>
              </motion.div>
            ) : (
              <div className="flex flex-col items-center justify-center text-on-secondary-container hover:text-primary transition-colors py-1 px-2.5 sm:px-4">
                <Icon size={20} strokeWidth={2} />
                <span className="text-[10px] font-semibold uppercase tracking-wider mt-1">{tab.label}</span>
              </div>
            )}
          </button>
        );
      })}
    </nav>
  );
}
