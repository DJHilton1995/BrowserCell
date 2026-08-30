import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, Sparkles, Loader2 } from 'lucide-react';

interface Message {
  role: 'user' | 'model';
  text: string;
}

export function JoeyPalmaAIApp() {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'model', text: 'Hey there! I am JoeyPalmaAI. What can I help you with today?' }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg = input.trim();
    setInput('');
    const newMessages = [...messages, { role: 'user' as const, text: userMsg }];
    setMessages(newMessages);
    setLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg,
          history: messages.map(m => ({ role: m.role, text: m.text }))
        })
      });
      const data = await response.json();
      
      setMessages([...newMessages, { role: 'model', text: data.reply || data.error }]);
    } catch (err) {
      setMessages([...newMessages, { role: 'model', text: 'Oops, I lost connection to the server.' }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 bg-zinc-950 text-zinc-100 flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="bg-blue-900 border-b border-blue-800 px-4 pt-10 pb-4 flex items-center gap-3">
        <div className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center shadow-[0_0_15px_rgba(59,130,246,0.5)]">
          <Bot size={22} className="text-white" />
        </div>
        <div>
          <h2 className="font-semibold text-white flex items-center gap-1">
            JoeyPalmaAI <Sparkles size={14} className="text-blue-300" />
          </h2>
          <p className="text-xs text-blue-300">Powered by Gemini</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-5 bg-zinc-950">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex gap-3 max-w-[85%] ${msg.role === 'user' ? 'self-end' : 'self-start'}`}>
            {msg.role === 'model' && (
              <div className="w-8 h-8 rounded-full bg-blue-900 flex items-center justify-center flex-shrink-0 mt-1">
                <Bot size={16} className="text-blue-400" />
              </div>
            )}
            <div className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
              msg.role === 'user' 
                ? 'bg-blue-600 text-white rounded-tr-sm' 
                : 'bg-zinc-800 text-zinc-200 rounded-tl-sm border border-zinc-700'
            }`}>
              {msg.text}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex gap-3 self-start max-w-[85%]">
            <div className="w-8 h-8 rounded-full bg-blue-900 flex items-center justify-center flex-shrink-0 mt-1">
              <Loader2 size={16} className="text-blue-400 animate-spin" />
            </div>
            <div className="px-4 py-3 rounded-2xl bg-zinc-800 rounded-tl-sm border border-zinc-700 flex items-center gap-1 text-zinc-400">
               Thinking...
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <form onSubmit={send} className="bg-zinc-900 border-t border-zinc-800 p-3 flex items-center gap-2 mb-4">
        <input 
          type="text" 
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Ask Joey anything..."
          className="flex-1 bg-zinc-800 rounded-full px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-white placeholder-zinc-500"
        />
        <button 
          type="submit"
          disabled={!input.trim() || loading}
          className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white disabled:opacity-50 transition-opacity flex-shrink-0 shadow-[0_0_10px_rgba(37,99,235,0.4)]"
        >
          <Send size={18} className="-ml-0.5" />
        </button>
      </form>
    </div>
  );
}
