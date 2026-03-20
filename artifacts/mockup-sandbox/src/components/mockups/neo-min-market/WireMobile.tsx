import React from 'react';

const MARKET_DATA = [
  { rank: 1, builder: "alice.eth", score: 92, price: 1.45, change24h: 12.4, locked: "450k" },
  { rank: 2, builder: "bob.dev", score: 88, price: 0.98, change24h: 5.2, locked: "320k" },
  { rank: 3, builder: "charlie.sol", score: 85, price: 0.75, change24h: -2.1, locked: "210k" },
  { rank: 4, builder: "diana.lens", score: 81, price: 0.62, change24h: 8.7, locked: "185k" },
  { rank: 5, builder: "evan.eth", score: 79, price: 0.54, change24h: -1.4, locked: "140k" },
  { rank: 6, builder: "frank.btc", score: 76, price: 0.48, change24h: 3.1, locked: "115k" },
  { rank: 7, builder: "grace.arb", score: 73, price: 0.42, change24h: -0.5, locked: "95k" },
  { rank: 8, builder: "helen.op", score: 70, price: 0.38, change24h: 1.8, locked: "82k" }
];

export function WireMobile() {
  return (
    <div className="min-h-screen bg-[#0a0a0b] px-4 py-6 font-mono max-w-[375px] mx-auto">
      {/* Header */}
      <header className="mb-6">
        <div className="text-[10px] text-white/30 uppercase tracking-widest">Market</div>
      </header>

      {/* Summary strip */}
      <div className="flex items-center text-[10px] text-white/50 border-b border-white/5 pb-4 mb-2">
        <span>2.4M Locked</span>
        <span className="mx-3 text-white/20">|</span>
        <span>10 Builders</span>
      </div>

      {/* Builder list */}
      <div className="flex flex-col">
        {MARKET_DATA.map((row) => (
          <div key={row.rank} className="flex flex-col py-3 border-b border-white/5">
            {/* Top line */}
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <span className="text-white/30 text-xs w-4">{row.rank}</span>
                <span className="text-white/90 text-sm">{row.builder}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-emerald-400/90 text-sm">{row.score}</span>
                <button className="flex items-center justify-center w-6 h-6 border border-emerald-500/30 text-emerald-400/80 hover:bg-emerald-500/10 transition-colors">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                  </svg>
                </button>
              </div>
            </div>
            
            {/* Bottom line */}
            <div className="text-[10px] text-white/40 ml-6 flex items-center gap-1.5">
              <span>Price ${row.price.toFixed(2)}</span>
              <span className="text-white/20">·</span>
              <span className={row.change24h > 0 ? "text-emerald-400/70" : "text-red-400/70"}>
                24h {row.change24h > 0 ? "+" : ""}{row.change24h}%
              </span>
              <span className="text-white/20">·</span>
              <span>{row.locked} locked</span>
            </div>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="mt-6 text-[10px] text-white/20 text-center">
        showing 8 of 42
      </div>
    </div>
  );
}
