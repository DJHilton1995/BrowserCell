import React, { useState } from 'react';
import { Send, User, Phone, Video } from 'lucide-react';

export function TextyApp() {
  const [messages, setMessages] = useState([
    { id: 1, sender: 'Alice', text: 'Hey, are we still on for lunch?', time: '10:42 AM', isMe: false },
    { id: 2, sender: 'Me', text: 'Yes! See you at 12:30.', time: '10:45 AM', isMe: true },
  ]);
  const [input, setInput] = useState('');

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    
    const newMessages = [...messages, { id: Date.now(), sender: 'Me', text: input, time: 'Now', isMe: true }];
    setMessages(newMessages);
    setInput('');

    // Simulate response
    setTimeout(() => {
      setMessages(prev => [...prev, { 
        id: Date.now() + 1, 
        sender: 'Alice', 
        text: 'Oh cool! Let me get back to you on that.', 
        time: 'Now', 
        isMe: false 
      }]);
    }, 1500);
  };

  return (
    <div className="flex-1 bg-white flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="bg-zinc-50 border-b border-zinc-200 px-4 pt-10 pb-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-green-100 text-green-700 rounded-full flex items-center justify-center font-bold">
            A
          </div>
          <div>
            <h2 className="font-semibold text-zinc-900">Alice</h2>
            <p className="text-xs text-green-600">Online</p>
          </div>
        </div>
        <div className="flex gap-4 text-green-600">
          <Phone size={20} />
          <Video size={20} />
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 bg-zinc-50">
        {messages.map(msg => (
          <div key={msg.id} className={`flex flex-col max-w-[75%] ${msg.isMe ? 'self-end items-end' : 'self-start items-start'}`}>
            <div className={`px-4 py-2 rounded-2xl ${msg.isMe ? 'bg-green-500 text-white rounded-tr-sm' : 'bg-zinc-200 text-zinc-900 rounded-tl-sm'}`}>
              {msg.text}
            </div>
            <span className="text-[10px] text-zinc-400 mt-1">{msg.time}</span>
          </div>
        ))}
      </div>

      {/* Input */}
      <form onSubmit={send} className="bg-white border-t border-zinc-200 p-3 flex items-center gap-2 mb-4">
        <input 
          type="text" 
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Texty message..."
          className="flex-1 bg-zinc-100 rounded-full px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/50"
        />
        <button 
          type="submit"
          disabled={!input.trim()}
          className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center text-white disabled:opacity-50 transition-opacity"
        >
          <Send size={18} className="-ml-0.5" />
        </button>
      </form>
    </div>
  );
}
