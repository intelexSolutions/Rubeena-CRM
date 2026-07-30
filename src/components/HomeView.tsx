import { motion } from "motion/react";
import { Search, PlusCircle, LayoutGrid, Sparkles, FolderOpen, Calendar } from "lucide-react";
import { User, CardItem, ViewName } from "../types";

interface HomeViewProps {
  user: User;
  cards: CardItem[];
  cardsLoaded?: boolean;
  onNavigate: (view: ViewName) => void;
}

export default function HomeView({ user, cards, cardsLoaded = true, onNavigate }: HomeViewProps) {
  // Get time of day greeting
  const getGreeting = () => {
    const hr = new Date().getHours();
    if (hr < 12) return "Good morning";
    if (hr < 17) return "Good afternoon";
    return "Good evening";
  };

  // Last known count from a previous session — lets us show the real number
  // immediately instead of flashing "0" while the fetch is in flight.
  const cachedCount = (() => {
    const v = parseInt(localStorage.getItem("rubeena_asset_count") || "", 10);
    return Number.isNaN(v) ? null : v;
  })();

  // While still loading, prefer any cards already in memory, else the cached
  // count. Once loaded, the live count is authoritative.
  const totalAssetsCount = cardsLoaded
    ? cards.length
    : cards.length > 0
      ? cards.length
      : cachedCount;

  return (
    <div id="view-home" className="flex-grow flex flex-col p-6 pb-24 max-w-lg mx-auto w-full">
      {/* Bento Grid Header */}
      <motion.div 
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-6 mb-8 flex flex-col"
      >
        <span className="text-[10px] font-bold tracking-[0.2em] text-on-surface-variant uppercase mb-1">
          Operational Workspace
        </span>
        <h1 className="text-3xl font-black tracking-tight text-on-surface">
          {getGreeting()}, <span className="text-primary">{user.name}</span>
        </h1>
      </motion.div>

      {/* Bento Stats Grid */}
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.15 }}
        className="w-full mb-8"
      >
        {/* Total Assets Card */}
        <div className="bg-white rounded-[2rem] border border-outline-variant/60 shadow-xs p-6 flex flex-col justify-between">
          <div className="flex justify-between items-start mb-2">
            <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Total Assets</span>
          </div>
          <div className="flex items-baseline gap-2 mt-4">
            {totalAssetsCount === null ? (
              <span className="h-12 w-16 rounded-xl bg-surface-container animate-pulse" />
            ) : (
              <span className="text-5xl font-black text-on-surface leading-none">{totalAssetsCount}</span>
            )}
          </div>
        </div>
      </motion.div>

      {/* Main Interactive Bento Actions Card */}
      <div className="flex-grow flex items-center justify-center py-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
          className="grid grid-cols-2 gap-5"
        >
          {/* Explore button - Bento Dark Card style */}
          <button
            onClick={() => onNavigate("search")}
            className="w-[145px] h-[145px] bg-slate-900 text-white rounded-[2rem] flex items-center justify-center shadow-md hover:shadow-lg active:scale-90 transition-all duration-200 cursor-pointer group"
          >
            <Search size={36} className="text-primary-container group-hover:scale-110 transition-transform" strokeWidth={2.5} />
          </button>

          {/* Upload button - Bento Brand Card style */}
          <button
            onClick={() => onNavigate("upload")}
            className="w-[145px] h-[145px] bg-primary text-white rounded-[2rem] flex items-center justify-center shadow-md hover:shadow-lg active:scale-90 transition-all duration-200 cursor-pointer group"
          >
            <PlusCircle size={36} className="text-white group-hover:scale-110 transition-transform" strokeWidth={2.5} />
          </button>
        </motion.div>
      </div>
    </div>
  );
}
