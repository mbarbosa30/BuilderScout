import React from "react";
import { ArrowRight } from "lucide-react";

export const Signal = () => {
  return (
    <div className="min-h-screen bg-[#0a0a0b] text-white flex flex-col justify-center items-center px-6 selection:bg-emerald-500/30">
      <div className="max-w-4xl w-full flex flex-col items-center text-center space-y-16">
        <h1 className="text-5xl md:text-7xl lg:text-8xl font-medium tracking-tight leading-tight max-w-3xl">
          Back the builders you believe in.
        </h1>
        
        <div className="flex flex-col items-center space-y-8">
          <div className="font-mono text-3xl md:text-5xl text-neutral-300 tracking-tighter">
            42,100 SCOUT locked
          </div>
          
          <button className="group relative inline-flex items-center justify-center gap-3 bg-emerald-500 text-black px-8 py-4 rounded-full text-lg font-medium tracking-wide hover:bg-emerald-400 transition-all duration-300 ease-out hover:scale-105 active:scale-95">
            Enter Market
            <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>
      </div>
    </div>
  );
};
