import React from 'react';

const MARKET_DATA = [
  { rank: 1, builder: "alice.eth", score: 94, price: 1.72, change24h: 15.1, locked: "520k", backers: 156, sparkline: "0,8 7,10 14,5 21,7 28,3 35,6 42,2 48,1", trend: "up" },
  { rank: 2, builder: "bob.dev", score: 91, price: 1.45, change24h: 8.4, locked: "450k", backers: 128, sparkline: "0,12 7,9 14,10 21,6 28,8 35,4 42,5 48,2", trend: "up" },
  { rank: 3, builder: "charlie.sol", score: 85, price: 0.98, change24h: -2.1, locked: "320k", backers: 94, sparkline: "0,2 7,5 14,3 21,6 28,5 35,9 42,8 48,11", trend: "down" },
  { rank: 4, builder: "diana.lens", score: 82, price: 0.85, change24h: 11.2, locked: "280k", backers: 85, sparkline: "0,11 7,12 14,8 21,10 28,6 35,7 42,3 48,4", trend: "up" },
  { rank: 5, builder: "evan.eth", score: 79, price: 0.74, change24h: 4.5, locked: "210k", backers: 72, sparkline: "0,9 7,11 14,7 21,8 28,5 35,4 42,6 48,3", trend: "up" },
  { rank: 6, builder: "felix.base", score: 76, price: 0.62, change24h: -5.4, locked: "185k", backers: 65, sparkline: "0,3 7,2 14,5 21,4 28,8 35,7 42,10 48,12", trend: "down" },
  { rank: 7, builder: "grace.xyz", score: 73, price: 0.51, change24h: 2.1, locked: "140k", backers: 52, sparkline: "0,10 7,8 14,9 21,6 28,7 35,5 42,6 48,4", trend: "up" },
  { rank: 8, builder: "henry.ens", score: 68, price: 0.38, change24h: -8.3, locked: "95k", backers: 41, sparkline: "0,1 7,4 14,3 21,7 28,6 35,10 42,9 48,13", trend: "down" },
  { rank: 9, builder: "ivy.cb", score: 65, price: 0.25, change24h: 1.5, locked: "65k", backers: 28, sparkline: "0,8 7,10 14,9 21,8 28,7 35,8 42,6 48,5", trend: "up" },
  { rank: 10, builder: "jack.bld", score: 62, price: 0.18, change24h: -1.2, locked: "45k", backers: 12, sparkline: "0,4 7,3 14,6 21,5 28,8 35,7 42,9 48,10", trend: "down" }
];

export function Wire() {
  return (
    <div className="min-h-screen bg-[#0a0a0b] text-white p-8 md:p-12 font-mono selection:bg-emerald-500/30">
      <div className="max-w-6xl mx-auto">
        <header className="mb-8">
          <div className="text-[10px] text-white/30 uppercase tracking-widest">Market</div>
        </header>

        <div className="flex items-center gap-4 mb-8 text-[10px] border border-white/5 p-3">
          <div className="flex items-center gap-2">
            <span className="text-white/25 uppercase">Total Locked:</span>
            <span className="text-white/70">2.4M SCOUT</span>
          </div>
          <div className="w-[1px] h-3 bg-white/5"></div>
          <div className="flex items-center gap-2">
            <span className="text-white/25 uppercase">Builders:</span>
            <span className="text-white/70">10</span>
          </div>
          <div className="w-[1px] h-3 bg-white/5"></div>
          <div className="flex items-center gap-2">
            <span className="text-white/25 uppercase">Avg Score:</span>
            <span className="text-white/70">83.2</span>
          </div>
          <div className="w-[1px] h-3 bg-white/5"></div>
          <div className="flex items-center gap-2">
            <span className="text-white/25 uppercase">24h Volume:</span>
            <span className="text-white/70">48.2K</span>
          </div>
        </div>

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
                  <polyline points={row.sparkline} stroke="currentColor" strokeWidth="1" className={row.trend === "up" ? "text-emerald-400/60" : "text-red-400/60"} />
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

        <div className="mt-4 text-[10px] text-white/20 uppercase tracking-wider">
          showing 10 of 42 builders
        </div>
      </div>
    </div>
  );
}
