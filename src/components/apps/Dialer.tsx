import React, { useState, useEffect } from 'react';
import { Phone as PhoneIcon, Delete, User } from 'lucide-react';

export function PhoneApp() {
  const [number, setNumber] = useState('');
  const [calling, setCalling] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (calling) {
      timer = setInterval(() => {
        setCallDuration(prev => prev + 1);
      }, 1000);
    } else {
      setCallDuration(0);
    }
    return () => clearInterval(timer);
  }, [calling]);

  const handlePress = (digit: string) => {
    if (number.length < 15) setNumber(prev => prev + digit);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  if (calling) {
    return (
      <div className="flex-1 bg-zinc-900 flex flex-col h-full items-center justify-between py-20 px-8 text-white relative">
        <div className="absolute inset-0 bg-gradient-to-b from-green-900/30 to-transparent pointer-events-none" />
        
        <div className="flex flex-col items-center gap-6 z-10">
          <div className="w-24 h-24 bg-zinc-800 rounded-full flex items-center justify-center border-4 border-green-500/30">
            <User size={48} className="text-zinc-400" />
          </div>
          <div className="text-center">
            <h2 className="text-3xl font-light tracking-wider mb-2">{number}</h2>
            <p className="text-green-400">{formatTime(callDuration)}</p>
          </div>
        </div>

        <button 
          onClick={() => setCalling(false)}
          className="w-16 h-16 bg-red-500 rounded-full flex items-center justify-center hover:bg-red-600 transition-colors shadow-lg shadow-red-500/20 active:scale-95 z-10"
        >
          <PhoneIcon size={28} className="rotate-[135deg]" fill="currentColor" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-white flex flex-col h-full overflow-hidden">
      <div className="flex-1 flex flex-col items-center justify-end pb-8 px-8">
        <div className="h-16 flex items-center justify-center w-full mb-8 relative">
          <span className="text-4xl font-light text-zinc-800 tracking-wider">
            {number || '\u00A0'}
          </span>
          {number && (
            <button 
              onClick={() => setNumber(prev => prev.slice(0, -1))}
              className="absolute right-0 p-2 text-zinc-400 hover:text-zinc-600 active:scale-95"
            >
              <Delete size={24} />
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-x-6 gap-y-4 mb-10 w-full max-w-[280px]">
          {[
            { n: '1', l: '' }, { n: '2', l: 'ABC' }, { n: '3', l: 'DEF' },
            { n: '4', l: 'GHI' }, { n: '5', l: 'JKL' }, { n: '6', l: 'MNO' },
            { n: '7', l: 'PQRS' }, { n: '8', l: 'TUV' }, { n: '9', l: 'WXYZ' },
            { n: '*', l: '' }, { n: '0', l: '+' }, { n: '#', l: '' }
          ].map((key) => (
            <button
              key={key.n}
              onClick={() => handlePress(key.n)}
              className="w-16 h-16 rounded-full bg-zinc-100 flex flex-col items-center justify-center active:bg-zinc-200 transition-colors mx-auto"
            >
              <span className="text-2xl font-light text-zinc-800 leading-none">{key.n}</span>
              {key.l && <span className="text-[10px] font-semibold text-zinc-500 mt-1">{key.l}</span>}
            </button>
          ))}
        </div>

        <button 
          onClick={() => number && setCalling(true)}
          disabled={!number}
          className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center text-white disabled:opacity-50 disabled:bg-zinc-300 transition-all shadow-lg active:scale-95"
        >
          <PhoneIcon size={28} fill="currentColor" />
        </button>
      </div>
    </div>
  );
}
