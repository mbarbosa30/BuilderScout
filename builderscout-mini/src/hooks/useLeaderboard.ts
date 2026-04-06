"use client";
import { useQuery } from "@tanstack/react-query";
import { getLeaderboard, type LeaderboardEntry } from "@/lib/api";

export function useLeaderboard(limit = 50) {
  return useQuery<LeaderboardEntry[]>({
    queryKey: ["leaderboard", limit],
    queryFn: () => getLeaderboard(limit),
    refetchInterval: 30_000,
  });
}
