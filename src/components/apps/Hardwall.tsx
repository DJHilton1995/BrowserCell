import { useState } from 'react';
import { Shield, ShieldAlert, ShieldCheck, Activity, Lock, Globe } from 'lucide-react';

export function HardwallApp() {
  const [active, setActive] = useState(true);

  return (
    <div className="flex-1 bg-zinc-950 text-white flex flex-col h-full overflow-y-auto">
      <div className="bg-red-600 p-6 flex flex-col items-center justify-center pt-12 pb-8 rounded-b-[40px] shadow-lg">
        {active ? (
          <ShieldCheck size={64} className="text-white mb-2" />
        ) : (
          <ShieldAlert size={64} className="text-red-200 mb-2" />
        )}
        <h1 className="text-2xl font-bold tracking-wide">Hardwall</h1>
        <p className="text-red-200 text-sm">{active ? 'Device is protected' : 'Protection disabled'}</p>
      </div>

      <div className="p-6 flex-1 flex flex-col gap-6">
        <div className="flex items-center justify-between bg-zinc-900 p-4 rounded-2xl border border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-red-500/20 text-red-500 rounded-lg">
              <Shield size={24} />
            </div>
            <div>
              <h3 className="font-semibold">Master Firewall</h3>
              <p className="text-xs text-zinc-400">Block unauthorized access</p>
            </div>
          </div>
          <button 
            onClick={() => setActive(!active)}
            className={`w-12 h-6 rounded-full transition-colors flex items-center px-1 ${active ? 'bg-red-500' : 'bg-zinc-700'}`}
          >
            <div className={`w-4 h-4 bg-white rounded-full transition-transform ${active ? 'translate-x-6' : 'translate-x-0'}`} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 flex flex-col gap-2">
            <Lock className="text-zinc-400" size={20} />
            <span className="font-medium">App Lock</span>
            <span className="text-xs text-green-400">Enabled</span>
          </div>
          <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 flex flex-col gap-2">
            <Globe className="text-zinc-400" size={20} />
            <span className="font-medium">Web Shield</span>
            <span className="text-xs text-green-400">Enabled</span>
          </div>
          <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 flex flex-col gap-2 col-span-2">
            <div className="flex justify-between items-center">
              <Activity className="text-zinc-400" size={20} />
              <span className="text-xs text-zinc-500">Last 24h</span>
            </div>
            <span className="font-medium">Network Activity</span>
            <div className="mt-2 h-16 w-full flex items-end gap-1">
              {[40, 70, 45, 90, 60, 30, 80, 50, 100, 40].map((h, i) => (
                <div key={i} className="w-full bg-red-500/80 rounded-t-sm transition-all" style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
