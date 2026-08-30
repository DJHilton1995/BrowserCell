import { useState } from 'react';
import { Shield, ShieldAlert, ShieldCheck, Activity, Lock, Globe, Server } from 'lucide-react';

export function HardwallApp() {
  const [active, setActive] = useState(true);
  const [dnsProtocol, setDnsProtocol] = useState<'default' | 'doh' | 'dot'>('doh');
  const [customDnsUrl, setCustomDnsUrl] = useState('https://cloudflare-dns.com/dns-query');

  return (
    <div className="flex-1 bg-zinc-950 text-white flex flex-col h-full overflow-y-auto pb-8">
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
        {/* Main Firewall Toggle */}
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

        {/* Secure DNS Routing Config */}
        <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 flex flex-col gap-4">
          <div className="flex items-center gap-3 border-b border-zinc-800 pb-3">
            <div className="p-2 bg-blue-500/20 text-blue-500 rounded-lg">
              <Server size={20} />
            </div>
            <div>
              <h3 className="font-semibold text-sm">Secure DNS Routing</h3>
              <p className="text-[10px] text-zinc-400">Force DoH / DoT for local queries</p>
            </div>
          </div>
          
          <div className="flex flex-col gap-2">
            <label className="text-xs text-zinc-400">Protocol</label>
            <div className="flex bg-zinc-950 rounded-lg p-1">
              {(['default', 'doh', 'dot'] as const).map((proto) => (
                <button
                  key={proto}
                  onClick={() => setDnsProtocol(proto)}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors capitalize ${
                    dnsProtocol === proto ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {proto === 'default' ? 'Standard (53)' : proto}
                </button>
              ))}
            </div>
          </div>

          {(dnsProtocol === 'doh' || dnsProtocol === 'dot') && (
            <div className="flex flex-col gap-1.5 mt-1">
              <label className="text-xs text-zinc-400">Custom Resolver URL / IP</label>
              <input
                type="text"
                value={customDnsUrl}
                onChange={(e) => setCustomDnsUrl(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500 transition-colors"
                placeholder={dnsProtocol === 'doh' ? 'https://dns.example.com/dns-query' : 'tls://8.8.8.8:853'}
              />
              <p className="text-[10px] text-green-400 mt-1">
                {dnsProtocol === 'doh' ? '✓ Traffic encrypted via HTTPS (443)' : '✓ Traffic encrypted via TLS (853)'}
              </p>
            </div>
          )}
        </div>

        {/* Existing Grid */}
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 flex flex-col gap-2">
            <Lock className="text-zinc-400" size={20} />
            <span className="font-medium text-sm">App Lock</span>
            <span className="text-[10px] text-green-400">Enabled</span>
          </div>
          <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 flex flex-col gap-2">
            <Globe className="text-zinc-400" size={20} />
            <span className="font-medium text-sm">Web Shield</span>
            <span className="text-[10px] text-green-400">Enabled</span>
          </div>
          <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 flex flex-col gap-2 col-span-2">
            <div className="flex justify-between items-center">
              <Activity className="text-zinc-400" size={20} />
              <span className="text-xs text-zinc-500">Last 24h</span>
            </div>
            <span className="font-medium text-sm">Network Activity</span>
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
