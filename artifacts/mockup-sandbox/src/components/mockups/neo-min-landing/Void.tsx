import React from 'react';

export function Void() {
  return (
    <div className="min-h-screen bg-[#0a0a0b] text-white flex flex-col justify-center items-center px-6 font-sans">
      <div className="max-w-4xl w-full text-center space-y-24">
        {/* Headline */}
        <h1 className="text-6xl md:text-8xl font-extralight tracking-tight text-white/90">
          Builders Capital.<br />
          <span className="italic text-white/50">Powered by Conviction.</span>
        </h1>

        {/* Subtitle */}
        <p className="text-xl md:text-2xl font-light text-white/40 tracking-wide">
          Lock $SCOUT on builders you believe in.
        </p>

        {/* CTA */}
        <div>
          <button className="bg-[#10b981] hover:bg-[#059669] text-white px-10 py-4 text-sm tracking-widest uppercase transition-colors rounded-none">
            Get Started
          </button>
        </div>

        {/* Stats */}
        <div className="pt-24 flex flex-col md:flex-row justify-center items-center gap-12 md:gap-32 font-mono text-sm">
          <div className="flex flex-col items-center gap-2">
            <span className="text-white/80 text-xl">42.1K</span>
            <span className="text-white/30 uppercase tracking-widest text-xs">SCOUT Locked</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <span className="text-white/80 text-xl">8</span>
            <span className="text-white/30 uppercase tracking-widest text-xs">Builders</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <span className="text-white/80 text-xl">156</span>
            <span className="text-white/30 uppercase tracking-widest text-xs">Positions</span>
          </div>
        </div>
      </div>
    </div>
  );
}
