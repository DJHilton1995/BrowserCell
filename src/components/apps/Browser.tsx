import React, { useState } from 'react';
import { Search, Globe, ChevronLeft, ChevronRight, RotateCw, Home, Compass } from 'lucide-react';
import Markdown from 'react-markdown';

export function BrowserApp() {
  const defaultUrl = 'https://en.wikipedia.org/wiki/Special:Search?search=Technology';
  const [url, setUrl] = useState('');
  const [input, setInput] = useState('Technology');
  const [isLoading, setIsLoading] = useState(false);
  
  // Custom state for Google Search via Gemini
  const [searchResult, setSearchResult] = useState<string | null>(null);

  // Initialize with the default Wikipedia behavior if we want, or do a search.
  // Actually, let's just make the initial state a search.
  React.useEffect(() => {
    doSearch('Technology');
  }, []);

  const doSearch = async (query: string) => {
    setIsLoading(true);
    setSearchResult(null);
    setUrl('');
    
    try {
      const response = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });
      const data = await response.json();
      setSearchResult(data.result || data.error || 'No results found.');
    } catch (err) {
      setSearchResult('Search failed to connect to the server.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    
    setIsLoading(true);
    setSearchResult(null);
    
    // If not a URL, search via Gemini
    if (!input.startsWith('http://') && !input.startsWith('https://')) {
      doSearch(input);
    } else {
      // Enforce HTTPS
      const secureUrl = input.replace(/^http:\/\//i, 'https://');
      setUrl(secureUrl);
      if (input !== secureUrl) {
        setInput(secureUrl);
      }
    }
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
            className="flex-1 bg-transparent text-sm focus:outline-none text-zinc-800"
            placeholder="Search or enter URL"
          />
        </form>
      </div>

      {/* Web View Placeholder */}
      <div className="flex-1 relative bg-zinc-50 overflow-y-auto">
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-zinc-50 z-10">
            <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
          </div>
        )}
        
        {searchResult ? (
          <div className="p-4 overflow-y-auto h-full text-zinc-800">
            <div className="flex items-center gap-2 mb-4 text-blue-600 font-semibold border-b pb-2">
              <Compass size={20} />
              <span>AI Search Results</span>
            </div>
            <div className="markdown-body text-sm space-y-4">
              <Markdown>{searchResult}</Markdown>
            </div>
          </div>
        ) : url ? (
          <iframe 
            src={url} 
            className="w-full h-full border-none"
            sandbox="allow-scripts allow-same-origin allow-popups"
            onLoad={() => setIsLoading(false)}
            onError={() => setIsLoading(false)}
          />
        ) : null}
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
          onClick={() => {
            if (searchResult) {
              doSearch(input);
            } else if (url) {
              setIsLoading(true);
            }
          }}
          className="p-2 text-zinc-600 hover:text-zinc-900 active:scale-95"
        >
          <RotateCw size={20} />
        </button>
        <button 
          onClick={() => {
            setInput('Technology');
            doSearch('Technology');
          }}
          className="p-2 text-zinc-600 hover:text-zinc-900 active:scale-95"
        >
          <Home size={20} />
        </button>
      </div>
    </div>
  );
}
