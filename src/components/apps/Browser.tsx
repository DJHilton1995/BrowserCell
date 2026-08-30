import React, { useState } from 'react';
import { Search, Globe, ChevronLeft, ChevronRight, RotateCw, Home } from 'lucide-react';

export function BrowserApp() {
  const defaultUrl = 'https://en.wikipedia.org/wiki/Special:Search?search=Technology';
  const [url, setUrl] = useState(defaultUrl);
  const [input, setInput] = useState('Technology');
  const [isLoading, setIsLoading] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    
    setIsLoading(true);
    let finalUrl = input;
    // If not a URL, search Wikipedia
    if (!input.startsWith('http://') && !input.startsWith('https://')) {
      finalUrl = `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(input)}`;
    }
    setUrl(finalUrl);
  };

  return (
    <div className="flex-1 bg-white flex flex-col h-full overflow-hidden">
      {/* Top Bar */}
      <div className="bg-zinc-100 border-b border-zinc-200 pt-10 pb-2 px-3 flex flex-col gap-2">
        <form onSubmit={handleSubmit} className="flex items-center gap-2 bg-white rounded-full px-3 py-2 shadow-sm border border-zinc-200">
          <Search size={16} className="text-zinc-400" />
          <input 
            type="text" 
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="flex-1 bg-transparent text-sm focus:outline-none"
            placeholder="Search or enter URL"
          />
        </form>
      </div>

      {/* Web View Placeholder */}
      <div className="flex-1 relative bg-zinc-50">
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-zinc-50 z-10">
            <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
          </div>
        )}
        <iframe 
          src={url} 
          className="w-full h-full border-none"
          sandbox="allow-scripts allow-same-origin allow-popups"
          onLoad={() => setIsLoading(false)}
          onError={() => setIsLoading(false)}
        />
      </div>

      {/* Bottom Navigation */}
      <div className="h-14 bg-zinc-100 border-t border-zinc-200 flex items-center justify-around px-4">
        <button className="p-2 text-zinc-600 hover:text-zinc-900 active:scale-95 disabled:opacity-50">
          <ChevronLeft size={24} />
        </button>
        <button className="p-2 text-zinc-600 hover:text-zinc-900 active:scale-95 disabled:opacity-50">
          <ChevronRight size={24} />
        </button>
        <button 
          onClick={() => setIsLoading(true)}
          className="p-2 text-zinc-600 hover:text-zinc-900 active:scale-95"
        >
          <RotateCw size={20} />
        </button>
        <button 
          onClick={() => {
            setInput('Technology');
            setUrl(defaultUrl);
            setIsLoading(true);
          }}
          className="p-2 text-zinc-600 hover:text-zinc-900 active:scale-95"
        >
          <Home size={20} />
        </button>
      </div>
    </div>
  );
}
