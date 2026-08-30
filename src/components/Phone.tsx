import React, { useState, useEffect } from 'react';
import { AppId } from '../types';
import { HardwallApp } from './apps/Hardwall';
import { TextyApp } from './apps/Texty';
import { JoeyPalmaAIApp } from './apps/JoeyPalmaAI';
import { CalculatorApp } from './apps/Calculator';
import { CameraApp } from './apps/Camera';
import { BrowserApp } from './apps/Browser';
import { SettingsApp } from './apps/Settings';
import { PhoneApp as DialerApp } from './apps/Dialer';
import { Battery, Wifi, Signal, Shield, MessageSquare, Bot, Phone as PhoneIcon, Globe, Settings, Calculator, Camera } from 'lucide-react';

interface PhoneProps {
  currentApp: AppId;
  setCurrentApp: (app: AppId) => void;
}

export function Phone({ currentApp, setCurrentApp }: PhoneProps) {
  const [time, setTime] = useState(new Date());
  const [wallpaper, setWallpaper] = useState('bg-gradient-to-br from-indigo-900 via-purple-800 to-pink-900');

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const apps = [
    { id: 'hardwall', name: 'Hardwall', icon: Shield, color: 'bg-red-500' },
    { id: 'texty', name: 'Texty', icon: MessageSquare, color: 'bg-green-500' },
    { id: 'joeypalmaai', name: 'JoeyPalmaAI', icon: Bot, color: 'bg-blue-600' },
    { id: 'phone', name: 'Phone', icon: PhoneIcon, color: 'bg-emerald-400' },
    { id: 'browser', name: 'Browser', icon: Globe, color: 'bg-cyan-500' },
    { id: 'calculator', name: 'Calculator', icon: Calculator, color: 'bg-orange-500' },
    { id: 'camera', name: 'Camera', icon: Camera, color: 'bg-gray-700' },
    { id: 'settings', name: 'Settings', icon: Settings, color: 'bg-gray-500' },
  ] as const;

  const renderApp = () => {
    switch (currentApp) {
      case 'home':
        return (
          <div className="grid grid-cols-4 gap-4 p-4 mt-8">
            {apps.map((app) => (
              <button
                key={app.id}
                onClick={() => setCurrentApp(app.id)}
                className="flex flex-col items-center gap-1 focus:outline-none"
              >
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-sm ${app.color}`}>
                  <app.icon size={28} strokeWidth={1.5} />
                </div>
                <span className="text-xs font-medium text-white shadow-black drop-shadow-md">
                  {app.name}
                </span>
              </button>
            ))}
          </div>
        );
      case 'hardwall':
        return <HardwallApp />;
      case 'texty':
        return <TextyApp />;
      case 'joeypalmaai':
        return <JoeyPalmaAIApp />;
      case 'calculator':
        return <CalculatorApp />;
      case 'phone':
        return <DialerApp />;
      case 'browser':
        return <BrowserApp />;
      case 'camera':
        return <CameraApp />;
      case 'settings':
        return <SettingsApp currentWallpaper={wallpaper} setWallpaper={setWallpaper} />;
      default:
        return null;
    }
  };

  return (
    <div className="relative w-[380px] h-[780px] bg-black rounded-[50px] shadow-2xl p-3 ring-4 ring-neutral-800 flex flex-col items-center">
      {/* Power Button */}
      <div className="absolute right-[-6px] top-32 w-1.5 h-16 bg-neutral-800 rounded-r-md"></div>
      {/* Volume Buttons */}
      <div className="absolute left-[-6px] top-24 w-1.5 h-12 bg-neutral-800 rounded-l-md"></div>
      <div className="absolute left-[-6px] top-40 w-1.5 h-12 bg-neutral-800 rounded-l-md"></div>

      {/* Screen */}
      <div className="relative w-full h-full bg-zinc-900 rounded-[40px] overflow-hidden flex flex-col">
        {/* Background Image / Wallpaper */}
        {currentApp === 'home' && (
          <div 
            className={`absolute inset-0 opacity-80 ${wallpaper}`}
            style={{ zIndex: 0 }}
          />
        )}

        {/* Status Bar */}
        <div className="relative z-50 flex justify-between items-center px-6 pt-3 pb-2 text-white text-xs font-medium bg-gradient-to-b from-black/50 to-transparent">
          <span>
            {time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          {/* Notch */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-6 bg-black rounded-b-2xl"></div>
          <div className="flex items-center gap-2">
            <Signal size={14} />
            <Wifi size={14} />
            <Battery size={14} />
          </div>
        </div>

        {/* App Area */}
        <div className="relative z-10 flex-1 overflow-hidden flex flex-col">
          {renderApp()}
        </div>

        {/* Home Indicator */}
        <div className="relative z-50 w-full h-8 flex items-center justify-center pb-2 bg-gradient-to-t from-black/50 to-transparent">
          <button 
            onClick={() => setCurrentApp('home')}
            className="w-1/3 h-1.5 bg-white/50 rounded-full hover:bg-white/80 transition-colors"
          />
        </div>
      </div>
    </div>
  );
}
