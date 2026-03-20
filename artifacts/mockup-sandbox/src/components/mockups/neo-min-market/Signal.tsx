import React, { useState } from "react";

const BUILDERS = [
  {
    id: "1",
    name: "Alex Rivera",
    score: "94.2",
    locked: "12,450",
    backers: "142",
    price: "$2.40",
    sparkline: [20, 25, 22, 30, 28, 35, 42],
  },
  {
    id: "2",
    name: "Sam Chen",
    score: "88.7",
    locked: "8,920",
    backers: "89",
    price: "$1.85",
    sparkline: [15, 18, 16, 22, 25, 24, 28],
  },
  {
    id: "3",
    name: "Jordan Lee",
    score: "85.1",
    locked: "6,100",
    backers: "64",
    price: "$1.42",
    sparkline: [10, 12, 11, 15, 14, 18, 20],
  },
  {
    id: "4",
    name: "Casey Smith",
    score: "79.4",
    locked: "4,230",
    backers: "45",
    price: "$0.95",
    sparkline: [8, 9, 8, 12, 10, 14, 15],
  },
  {
    id: "5",
    name: "Taylor Wong",
    score: "72.8",
    locked: "2,840",
    backers: "31",
    price: "$0.65",
    sparkline: [5, 6, 5, 8, 7, 9, 10],
  },
];

const Sparkline = ({ data }: { data: number[] }) => {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const width = 100;
  const height = 30;
  
  const points = data.map((val, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = height - ((val - min) / range) * height;
    return `${x},${y}`;
  }).join(" ");

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <polyline
        fill="none"
        stroke="#10b981"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
};

export const Signal = () => {
  const [expandedId, setExpandedId] = useState<string>("1");

  return (
    <div className="min-h-screen bg-[#0a0a0b] text-white py-24 px-6 sm:px-12 md:px-24 selection:bg-emerald-500/30">
      <div className="max-w-5xl mx-auto">
        <header className="mb-24">
          <h1 className="text-4xl md:text-5xl font-medium tracking-tight text-neutral-400">
            Market
          </h1>
        </header>

        <div className="flex flex-col space-y-16">
          {BUILDERS.map((builder) => {
            const isExpanded = expandedId === builder.id;
            
            return (
              <div 
                key={builder.id}
                className="group cursor-pointer flex flex-col transition-all duration-300 ease-out"
                onClick={() => setExpandedId(isExpanded ? "" : builder.id)}
              >
                {/* Main Row */}
                <div className="flex items-end justify-between">
                  <h2 className="text-4xl md:text-6xl font-medium tracking-tight text-white group-hover:text-neutral-300 transition-colors">
                    {builder.name}
                  </h2>
                  
                  <div className="flex items-center gap-8 md:gap-12">
                    <span className="text-3xl md:text-5xl font-mono text-emerald-500 tracking-tighter">
                      {builder.score}
                    </span>
                    <button 
                      className="px-6 py-3 rounded-full bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500 hover:text-black font-medium tracking-wide transition-all duration-300 uppercase text-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        // lock action
                      }}
                    >
                      Lock
                    </button>
                  </div>
                </div>

                {/* Expanded Details */}
                <div 
                  className={`grid transition-all duration-500 ease-out ${
                    isExpanded ? "grid-rows-[1fr] opacity-100 mt-8" : "grid-rows-[0fr] opacity-0 mt-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="flex flex-wrap items-center gap-12 md:gap-24 pt-4 border-t border-neutral-800/50 text-neutral-400">
                      <div>
                        <div className="text-xs uppercase tracking-widest mb-2">Locked</div>
                        <div className="font-mono text-xl text-white">{builder.locked} <span className="text-neutral-500">SCOUT</span></div>
                      </div>
                      
                      <div>
                        <div className="text-xs uppercase tracking-widest mb-2">Backers</div>
                        <div className="font-mono text-xl text-white">{builder.backers}</div>
                      </div>
                      
                      <div>
                        <div className="text-xs uppercase tracking-widest mb-2">Price</div>
                        <div className="font-mono text-xl text-white">{builder.price}</div>
                      </div>
                      
                      <div className="ml-auto">
                        <div className="text-xs uppercase tracking-widest mb-2 text-right">7D</div>
                        <Sparkline data={builder.sparkline} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
