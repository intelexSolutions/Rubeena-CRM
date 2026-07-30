import { useState } from "react";
import { User as UserIcon, LogOut, ShieldCheck, LayoutGrid } from "lucide-react";
import { User, ViewName } from "../types";

interface HeaderProps {
  user: User | null;
  onLogout: () => void;
  onNavigate: (view: ViewName) => void;
}

export default function Header({ user, onLogout, onNavigate }: HeaderProps) {
  const [showMenu, setShowMenu] = useState(false);
  const avatar = user?.picture || user?.avatarUrl;

  return (
    <header className="w-full sticky top-0 z-40 bg-surface/90 backdrop-blur-md shadow-xs border-b border-outline-variant/10 flex items-center justify-between px-4 sm:px-6 h-14">
      <button
        onClick={() => onNavigate("home")}
        className="font-extrabold text-lg sm:text-xl tracking-tight text-primary cursor-pointer"
      >
        Rubeena Enterprises
      </button>

      {user && (
        <div className="relative">
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-surface-container-high border border-outline-variant/20 overflow-hidden transition-all duration-150 cursor-pointer active:scale-95"
          >
            {avatar ? (
              <img src={avatar} alt={user.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <UserIcon size={18} className="text-primary" />
            )}
          </button>

          {showMenu && (
            <>
              <div className="fixed inset-0 z-40 cursor-default" onClick={() => setShowMenu(false)} />
              <div className="absolute right-0 mt-2 w-56 bg-surface-container-lowest border border-outline-variant/30 rounded-xl shadow-lg p-1.5 z-50">
                <div className="px-3 py-2 border-b border-outline-variant/20 mb-1 flex items-center gap-1.5">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-on-surface truncate">{user.name}</p>
                    <p className="text-[10px] text-outline truncate">{user.email}</p>
                  </div>
                  {user.isAdmin && (
                    <span className="ml-auto text-[9px] font-bold uppercase bg-primary/10 text-primary px-1.5 py-0.5 rounded-full flex-shrink-0">
                      Admin
                    </span>
                  )}
                </div>

                <button
                  onClick={() => {
                    setShowMenu(false);
                    onNavigate("gallery");
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container rounded-lg cursor-pointer transition-colors"
                >
                  <LayoutGrid size={14} className="text-on-surface-variant" />
                  <span>View all items</span>
                </button>

                {user.isAdmin && (
                  <button
                    onClick={() => {
                      setShowMenu(false);
                      onNavigate("admin");
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container rounded-lg cursor-pointer transition-colors"
                  >
                    <ShieldCheck size={14} className="text-primary" />
                    <span>Admin panel</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    setShowMenu(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors mt-0.5 border-t border-outline-variant/20 pt-2"
                >
                  <LogOut size={14} />
                  <span>Sign Out</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </header>
  );
}
