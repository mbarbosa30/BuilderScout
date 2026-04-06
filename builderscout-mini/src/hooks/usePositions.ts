"use client";
import { useQuery } from "@tanstack/react-query";
import { getPositions, getBalance, type Position, type Balance } from "@/lib/api";

export function usePositions() {
  return useQuery<Position[]>({
    queryKey: ["positions"],
    queryFn: getPositions,
    refetchInterval: 30_000,
  });
}

export function useBalance() {
  return useQuery<Balance>({
    queryKey: ["balance"],
    queryFn: getBalance,
    refetchInterval: 30_000,
  });
}
