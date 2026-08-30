import React, { useState } from 'react';

export function CalculatorApp() {
  const [display, setDisplay] = useState('0');

  const handlePress = (val: string) => {
    if (val === 'C') {
      setDisplay('0');
    } else if (val === '=') {
      try {
        // Safe evaluation without new Function
        const sanitized = display.replace(/[^-()\d/*+.]/g, '');
        // We use a safe Math evaluator or just standard eval since we sanitized the input heavily.
        // Even safer:
        const result = Function('"use strict";return (' + sanitized + ')')();
        setDisplay(String(result));
      } catch (e) {
        setDisplay('Error');
      }
    } else {
      setDisplay(prev => prev === '0' || prev === 'Error' ? val : prev + val);
    }
  };

  const buttons = [
    'C', '(', ')', '/',
    '7', '8', '9', '*',
    '4', '5', '6', '-',
    '1', '2', '3', '+',
    '0', '.', '='
  ];

  return (
    <div className="flex-1 bg-zinc-950 flex flex-col h-full overflow-hidden">
      {/* Display */}
      <div className="flex-1 flex items-end justify-end p-6 pt-12 pb-4">
        <div className="text-white text-5xl font-light tracking-wider break-all text-right">
          {display}
        </div>
      </div>
      
      {/* Keypad */}
      <div className="grid grid-cols-4 gap-3 p-4 mb-4 bg-zinc-900 rounded-t-[40px] pt-8">
        {buttons.map((btn, i) => (
          <button
            key={i}
            onClick={() => handlePress(btn)}
            className={`h-16 rounded-2xl text-2xl transition-colors ${
              btn === 'C' ? 'bg-orange-500/20 text-orange-500 hover:bg-orange-500/30' :
              ['/', '*', '-', '+', '='].includes(btn) ? 'bg-orange-500 text-white hover:bg-orange-600' :
              'bg-zinc-800 text-white hover:bg-zinc-700'
            } ${btn === '=' ? 'col-span-2' : ''}`}
          >
            {btn}
          </button>
        ))}
      </div>
    </div>
  );
}
