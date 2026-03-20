import React from 'react';

const BUILDERS = [
  { id: 1, name: 'Alice Chen', initial: 'A', score: '94', locked: '12.4K' },
  { id: 2, name: 'Bob Smith', initial: 'B', score: '88', locked: '8.2K' },
  { id: 3, name: 'Charlie Lee', initial: 'C', score: '85', locked: '5.1K' },
  { id: 4, name: 'Diana Prince', initial: 'D', score: '81', locked: '3.7K' },
  { id: 5, name: 'Evan Wright', initial: 'E', score: '79', locked: '2.9K' },
];

export function Void() {
  return (
    <div className="min-h-screen bg-[#0a0a0b] text-white py-32 px-6 md:px-12 font-sans">
      <div className="max-w-5xl mx-auto">
        <header className="mb-32">
          <h1 className="text-5xl font-extralight tracking-tight text-white/90">Market</h1>
        </header>

        <div className="w-full">
          {/* Table Header */}
          <div className="grid grid-cols-4 gap-8 mb-16 text-xs uppercase tracking-widest text-white/30 font-mono">
            <div>Builder</div>
            <div className="text-right">Score</div>
            <div className="text-right">SCOUT Locked</div>
            <div className="text-right">Action</div>
          </div>

          {/* Table Body */}
          <div className="space-y-12">
            {BUILDERS.map((builder) => (
              <div key={builder.id} className="grid grid-cols-4 gap-8 items-center group">
                <div className="flex items-center gap-6">
                  <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-xs font-mono text-white/50">
                    {builder.initial}
                  </div>
                  <span className="text-lg font-light text-white/80">{builder.name}</span>
                </div>
                
                <div className="text-right font-mono text-white/60">
                  {builder.score}
                </div>
                
                <div className="text-right font-mono text-white/60">
                  {builder.locked}
                </div>
                
                <div className="flex justify-end">
                  <button className="border border-[#10b981]/30 hover:border-[#10b981] text-[#10b981] px-6 py-2 text-xs uppercase tracking-widest transition-colors font-mono rounded-none">
                    Lock
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
