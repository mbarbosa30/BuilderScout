import React from 'react';

const MARKET_DATA = [
  { rank: 1, builder: "alice.eth", score: 92, price: 1.45, change24h: 12.4, locked: "450k", backers: 128, trend: "up" },
  { rank: 2, builder: "bob.dev", score: 88, price: 0.98, change24h: 5.2, locked: "320k", backers: 94, trend: "up" },
  { rank: 3, builder: "charlie.sol", score: 85, price: 0.75, change24h: -2.1, locked: "210k", backers: 65, trend: "down" },
  { rank: 4, builder: "diana.lens", score: 81, price: 0.62, change24h: 8.7, locked: "185k", backers: 52, trend: "up" },
  { rank: 5, builder: "evan.eth", score: 79, price: 0.54, change24h: -1.4, locked: "140k", backers: 41, trend: "down" }
];

export function Wire() {
  return (
    <div className="min-h-screen bg-[#0a0a0b] text-white p-8 md:p-12 font-mono selection:bg-emerald-500/30">
      <div className="max-w-6xl mx-auto">
        <header className="mb-8">
          <div className="text-[10px] text-white/30 uppercase tracking-widest">Market</div>
        </header>

        <div className="w-full text-left border-t border-white/5">
          <div className="grid grid-cols-[40px_2fr_1fr_1fr_1fr_1fr_1fr_80px_60px] gap-4 py-3 border-b border-white/5 text-[10px] text-white/25 uppercase tracking-wider">
            <div>#</div>
            <div>Builder</div>
            <div className="text-right">Score</div>
            <div className="text-right">Price</div>
            <div className="text-right">24h %</div>
            <div className="text-right">Locked</div>
            <div className="text-right">Backers</div>
            <div className="text-center">7d</div>
            <div></div>
          </div>

          {MARKET_DATA.map((row) => (
            <div key={row.rank} className="grid grid-cols-[40px_2fr_1fr_1fr_1fr_1fr_1fr_80px_60px] gap-4 py-4 border-b border-white/5 items-center text-xs hover:bg-white/[0.02] transition-colors">
              <div className="text-white/40">{row.rank}</div>
              <div className="text-white/90">{row.builder}</div>
              <div className="text-right text-emerald-400/90">{row.score}</div>
              <div className="text-right text-white/70">${row.price.toFixed(2)}</div>
              <div className={`text-right ${row.change24h > 0 ? 'text-green-400/70' : 'text-red-400/70'}`}>
                {row.change24h > 0 ? '+' : ''}{row.change24h}%
              </div>
              <div className="text-right text-white/60">{row.locked}</div>
              <div className="text-right text-white/60">{row.backers}</div>
              <div className="flex justify-center items-center h-full">
                <svg width="48" height="14" viewBox="0 0 48 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                  {row.trend === "up" ? (
                    <polyline points="0,12 12,8 24,10 36,4 48,2" stroke="currentColor" strokeWidth="1" className="text-emerald-400/60" />
                  ) : (
                    <polyline points="0,2 12,6 24,4 36,10 48,12" stroke="currentColor" strokeWidth="1" className="text-red-400/60" />
                  )}
                </svg>
              </div>
              <div className="flex justify-end">
                <button className="px-2 py-1 border border-emerald-500/20 text-emerald-400/80 hover:bg-emerald-500/10 transition-colors text-[10px] uppercase tracking-wider flex items-center gap-1">
                  <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                  </svg>
                  Lock
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
