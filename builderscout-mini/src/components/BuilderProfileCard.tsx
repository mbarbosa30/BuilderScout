"use client";
import { Identity, Avatar, Name, Badge } from "@coinbase/onchainkit/identity";
import { base } from "wagmi/chains";

interface BuilderProfileCardProps {
  walletAddress?: string;
  displayName: string;
  imageUrl: string | null;
  score: number | null;
  talentScore: number;
  twitterHandle: string | null;
  mainRole: string | null;
}

export default function BuilderProfileCard({
  walletAddress,
  displayName,
  imageUrl,
  score,
  talentScore,
  twitterHandle,
  mainRole,
}: BuilderProfileCardProps) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded p-4" data-testid="builder-profile-card">
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 rounded-full bg-zinc-800 overflow-hidden flex-shrink-0">
          {walletAddress ? (
            <Identity
              address={walletAddress as `0x${string}`}
              chain={base}
              className="!bg-transparent !p-0"
            >
              <Avatar className="w-12 h-12" />
            </Identity>
          ) : imageUrl ? (
            <img src={imageUrl} alt={displayName} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-zinc-400 text-lg">
              {displayName.charAt(0)}
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            {walletAddress ? (
              <Identity
                address={walletAddress as `0x${string}`}
                chain={base}
                className="!bg-transparent !p-0"
              >
                <Name className="text-sm font-semibold text-white" />
                <Badge className="w-3 h-3" />
              </Identity>
            ) : (
              <span className="text-sm font-semibold text-white">{displayName}</span>
            )}
          </div>

          {mainRole && (
            <p className="text-[10px] text-zinc-500 mt-0.5">{mainRole}</p>
          )}

          <div className="flex items-center gap-3 mt-2">
            {score !== null && (
              <div className="text-[10px]">
                <span className="text-zinc-500">BQI </span>
                <span className="font-mono text-emerald-400">{score}</span>
              </div>
            )}
            {talentScore > 0 && (
              <div className="text-[10px]">
                <span className="text-zinc-500">Talent </span>
                <span className="font-mono text-emerald-400">{talentScore}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 mt-3 pt-3 border-t border-zinc-800">
        {twitterHandle && (
          <a
            href={`https://x.com/${twitterHandle}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] text-zinc-500 hover:text-emerald-400 transition-colors"
            data-testid="link-twitter"
          >
            @{twitterHandle} ↗
          </a>
        )}
      </div>
    </div>
  );
}
