import React from 'react';
import { Settings as SettingsIcon, Image, Moon, Volume2, Shield } from 'lucide-react';

interface SettingsAppProps {
  currentWallpaper: string;
  setWallpaper: (w: string) => void;
}

export function SettingsApp({ currentWallpaper, setWallpaper }: SettingsAppProps) {
  const wallpapers = [
    { id: 'default', bg: 'bg-gradient-to-br from-indigo-900 via-purple-800 to-pink-900', label: 'Default' },
    { id: 'dark', bg: 'bg-zinc-950', label: 'Dark Solid' },
    { id: 'blue', bg: 'bg-gradient-to-br from-blue-900 to-cyan-800', label: 'Ocean' },
    { id: 'forest', bg: 'bg-gradient-to-tr from-green-900 to-emerald-700', label: 'Forest' },
  ];

  return (
    <div className="flex-1 bg-zinc-50 flex flex-col h-full overflow-y-auto">
      <div className="pt-12 pb-6 px-6 bg-white border-b border-zinc-200">
        <h1 className="text-3xl font-bold text-zinc-900">Settings</h1>
      </div>

      <div className="p-4 flex flex-col gap-6">
        
        {/* Wallpaper Section */}
        <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-sm">
          <div className="p-4 border-b border-zinc-100 flex items-center gap-3">
            <div className="p-2 bg-blue-100 text-blue-600 rounded-xl">
              <Image size={20} />
            </div>
            <h2 className="font-semibold text-zinc-800">Wallpaper</h2>
          </div>
          <div className="p-4 grid grid-cols-2 gap-3">
            {wallpapers.map((wp) => (
              <button
                key={wp.id}
                onClick={() => setWallpaper(wp.bg)}
                className={`h-24 rounded-xl border-2 transition-all flex items-end p-2 ${wp.bg} ${
                  currentWallpaper === wp.bg ? 'border-blue-500 scale-95 shadow-md ring-2 ring-blue-500/20' : 'border-transparent hover:scale-[0.98]'
                }`}
              >
                <span className="text-white text-xs font-medium bg-black/40 px-2 py-1 rounded backdrop-blur-sm">
                  {wp.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Dummy Settings Sections */}
        <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm divide-y divide-zinc-100">
          <div className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-100 text-indigo-600 rounded-xl">
                <Moon size={20} />
              </div>
              <span className="font-medium text-zinc-800">Do Not Disturb</span>
            </div>
            <div className="w-12 h-6 bg-zinc-200 rounded-full"></div>
          </div>
          
          <div className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-100 text-emerald-600 rounded-xl">
                <Volume2 size={20} />
              </div>
              <span className="font-medium text-zinc-800">Sounds & Haptics</span>
            </div>
          </div>

          <div className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-red-100 text-red-600 rounded-xl">
                <Shield size={20} />
              </div>
              <span className="font-medium text-zinc-800">Privacy & Security</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
