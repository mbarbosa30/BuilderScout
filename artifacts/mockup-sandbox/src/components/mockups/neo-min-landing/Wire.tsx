import React from 'react';

export function Wire() {
  return (
    <div className="min-h-screen bg-[#0a0a0b] text-white flex flex-col font-sans selection:bg-emerald-500/30">
      <div className="flex-1 flex flex-col justify-center px-8 md:px-12 max-w-4xl">
        <div className="mb-12">
          <h1 className="text-2xl md:text-3xl font-light tracking-tight mb-4 text-white/90">
            Builders Capital. <span className="italic text-white/50">Powered by Conviction.</span>
          </h1>
          <p className="text-white/50 text-sm md:text-base max-w-lg mb-8 font-light">
            Lock $SCOUT on builders you believe in. When they improve, your position grows.
          </p>
          <button className="px-5 py-2 border border-emerald-500/30 text-emerald-400/90 hover:bg-emerald-500/5 transition-colors text-xs font-mono tracking-widest uppercase">
            Get Started
          </button>
        </div>
        
        <div className="border-t border-white/5 pt-4 flex flex-wrap gap-8 text-xs font-mono tracking-wider">
          <div className="flex flex-col gap-1.5">
            <span className="text-white/30 uppercase text-[10px]">SCOUT Locked</span>
            <span className="text-white/80">24,592,100</span>
          </div>
          <div className="w-[1px] bg-white/5 h-8"></div>
          <div className="flex flex-col gap-1.5">
            <span className="text-white/30 uppercase text-[10px]">Builders</span>
            <span className="text-white/80">1,204</span>
          </div>
          <div className="w-[1px] bg-white/5 h-8"></div>
          <div className="flex flex-col gap-1.5">
            <span className="text-white/30 uppercase text-[10px]">Positions</span>
            <span className="text-white/80">8,439</span>
          </div>
        </div>
      </div>
    </div>
  );
}
