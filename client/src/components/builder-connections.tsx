import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccount, useSignMessage } from "wagmi";
import { useAppKit } from "@reown/appkit/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import {
  AlertCircle,
  Check,
  CircleHelp,
  Github,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Unlink,
  Wallet,
} from "lucide-react";

type Provider = "wallet" | "talent" | "github" | "x" | "farcaster" | "email";
type AccountConnection = {
  provider: Provider;
  status: "connected" | "unverified" | "disconnected" | "unavailable";
  identity: string | null;
  message: string;
  canConnect: boolean;
  canRefresh: boolean;
  canDisconnect: boolean;
};

type ConnectionsResponse = { accounts: AccountConnection[]; githubProof: string };

const PROVIDER_NAMES: Record<Provider, string> = {
  wallet: "Wallet",
  talent: "Talent Protocol",
  github: "GitHub",
  x: "X",
  farcaster: "Farcaster",
  email: "Email",
};

const STATUS_NAMES: Record<AccountConnection["status"], string> = {
  connected: "Connected",
  unverified: "Unverified",
  disconnected: "Not connected",
  unavailable: "Unavailable",
};

async function responseJson<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || "The request could not be completed.");
  return data as T;
}

export function BuilderConnections({ onVerifyEmail }: { onVerifyEmail: () => void }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  const { address, isConnected } = useAccount();
  const { open: openAppKit } = useAppKit();
  const { signMessageAsync } = useSignMessage();
  const [githubHandle, setGithubHandle] = useState("");
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const { data, isLoading, isError, refetch } = useQuery<ConnectionsResponse>({
    queryKey: ["/api/builder/connections"],
    queryFn: async () => responseJson<ConnectionsResponse>(
      await fetch("/api/builder/connections", { credentials: "include" }),
    ),
    retry: false,
  });

  async function refreshQueries() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] }),
      queryClient.invalidateQueries({ queryKey: ["/api/builder/profile"] }),
      queryClient.invalidateQueries({ queryKey: ["/api/builder/connections"] }),
    ]);
  }

  async function runAction(key: string, action: () => Promise<unknown>, successTitle: string) {
    setBusy(key);
    setActionError("");
    try {
      await action();
      await refreshQueries();
      toast({ title: successTitle });
    } catch (error) {
      const message = error instanceof Error ? error.message : "The request could not be completed.";
      setActionError(message);
      toast({ title: "Connection update failed", description: message, variant: "destructive" });
    } finally {
      setBusy(null);
    }
  }

  async function connectWallet() {
    if (!isConnected || !address) {
      await openAppKit();
      return;
    }
    await runAction("wallet", async () => {
      const params = new URLSearchParams({ intent: "link", walletAddress: address });
      const { nonce, message } = await responseJson<{ nonce: string; message: string }>(
        await fetch(`/api/auth/nonce?${params.toString()}`, { credentials: "include" }),
      );
      if (!nonce || !message) throw new Error("The wallet-link challenge was incomplete. Try again.");
      const signature = await signMessageAsync({ message });
      await responseJson(await fetch("/api/auth/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          walletAddress: address,
          signature,
          domain: window.location.host,
          intent: "link",
        }),
      }));
    }, "Wallet linked");
  }

  async function submitGithub(event: React.FormEvent) {
    event.preventDefault();
    if (!githubHandle.trim()) return;
    await runAction("github", async () => {
      const response = await fetch("/api/builder/connections/github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ handle: githubHandle.trim().replace(/^@/, "") }),
      });
      const result = await responseJson<{ message?: string }>(response);
      if (result.message) toast({ title: "GitHub update", description: result.message });
    }, "GitHub connection updated");
  }

  async function connectTalent() {
    await runAction("talent", async () => {
      await responseJson(await fetch("/api/builder/connections/talent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({}),
      }));
    }, "Talent connection updated");
  }

  async function connectEmail(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 12 || new TextEncoder().encode(password).length > 72) {
      setActionError("Password must be at least 12 characters and no more than 72 bytes when encoded as UTF-8.");
      return;
    }
    await runAction("email", async () => {
      await responseJson(await fetch("/api/builder/connections/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          password,
          ...(currentPassword ? { currentPassword } : {}),
        }),
      }));
      setPassword("");
      setCurrentPassword("");
    }, "Email login method updated");
  }

  async function disconnect(provider: Provider) {
    await runAction(`disconnect-${provider}`, async () => {
      await responseJson(await fetch(`/api/builder/connections/${provider}/disconnect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({}),
      }));
    }, `${PROVIDER_NAMES[provider]} disconnected`);
  }

  const accountByProvider = new Map(data?.accounts.map((account) => [account.provider, account]) ?? []);
  const providers: Provider[] = ["wallet", "email", "github", "talent", "x", "farcaster"];

  return (
    <section className="border border-foreground/5 p-4 sm:p-6" data-testid="section-connected-accounts">
      <div className="flex items-start justify-between gap-4 mb-2">
        <div>
          <h2 className="font-mono text-xs uppercase tracking-[0.15em] font-medium flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-green-500" /> Connected accounts
          </h2>
          <p className="text-xs text-muted-foreground mt-2 max-w-2xl">
            Optional ways to sign in and prove ownership. Publicly entered handles are self-declared until the service reports them connected.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading} aria-label="Refresh connected accounts">
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3 mt-5" aria-label="Loading connected accounts">
          {[0, 1, 2].map((item) => <div key={item} className="h-20 bg-muted/30 animate-pulse border border-foreground/5" />)}
        </div>
      ) : isError || !data ? (
        <div className="mt-5 border border-destructive/20 bg-destructive/5 p-4 flex items-start gap-3">
          <AlertCircle className="h-4 w-4 text-destructive mt-0.5" />
          <div className="flex-1">
            <p className="text-sm">Could not load connected accounts.</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>Retry</Button>
          </div>
        </div>
      ) : (
        <div className="mt-5 divide-y divide-foreground/5 border-y border-foreground/5">
          {providers.map((provider) => {
            const account = accountByProvider.get(provider);
            if (!account) return null;
            const busyKey = busy === provider || busy === `disconnect-${provider}`;
            return (
              <article key={provider} className="py-4 first:pt-4 last:pb-4" data-testid={`connection-${provider}`}>
                <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <div className="h-9 w-9 shrink-0 border border-foreground/10 flex items-center justify-center text-muted-foreground">
                      {provider === "wallet" ? <Wallet className="h-4 w-4" />
                        : provider === "github" ? <Github className="h-4 w-4" />
                        : provider === "email" ? <Mail className="h-4 w-4" />
                        : <CircleHelp className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-medium">{PROVIDER_NAMES[provider]}</h3>
                        <span className={`font-mono text-[9px] uppercase tracking-[0.1em] px-1.5 py-0.5 border ${
                          account.status === "connected" ? "text-emerald-500 border-emerald-500/20 bg-emerald-500/5"
                            : account.status === "unverified" ? "text-amber-500 border-amber-500/20 bg-amber-500/5"
                            : "text-muted-foreground border-foreground/10"
                        }`}>
                          {account.status === "connected" && <Check className="inline h-3 w-3 mr-1" />}
                          {STATUS_NAMES[account.status]}
                        </span>
                      </div>
                      {account.identity && <p className="font-mono text-xs text-foreground/70 mt-1 break-all">{account.identity}</p>}
                      <p className="text-xs text-muted-foreground mt-1">{account.message}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 sm:justify-end sm:shrink-0 sm:max-w-[260px]">
                    {provider === "wallet" && account.canConnect && (
                      <Button size="sm" variant="outline" onClick={() => void connectWallet()} disabled={busyKey} data-testid="button-link-wallet">
                        {busy === "wallet" ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Wallet className="h-3.5 w-3.5 mr-1.5" />}
                        {isConnected ? "Link connected wallet" : "Choose wallet"}
                      </Button>
                    )}
                    {provider === "talent" && (account.canConnect || account.canRefresh) && (
                      <Button size="sm" variant="outline" onClick={() => void connectTalent()} disabled={busyKey} data-testid="button-link-talent">
                        {busy === "talent" ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <RefreshCw className="h-3.5 w-3.5 mr-1.5" />}
                        {account.canRefresh ? "Refresh Talent" : "Connect Talent"}
                      </Button>
                    )}
                    {account.canDisconnect && (
                      <Button size="sm" variant="ghost" onClick={() => void disconnect(provider)} disabled={busyKey} data-testid={`button-disconnect-${provider}`}>
                        {busy === `disconnect-${provider}` ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Unlink className="h-3.5 w-3.5 mr-1.5" />}
                        Disconnect
                      </Button>
                    )}
                  </div>
                </div>

                {provider === "wallet" && account.canConnect && isConnected && address && (
                  <p className="ml-12 mt-2 text-[11px] font-mono text-muted-foreground">Selected wallet: {address}</p>
                )}

                {provider === "github" && (account.canConnect || account.canRefresh) && (
                  <form onSubmit={submitGithub} className="ml-0 sm:ml-12 mt-3 p-3 border border-foreground/5 bg-foreground/[0.015]">
                    <p className="text-xs text-muted-foreground mb-2">
                      To verify ownership, add this exact proof to your <a className="underline underline-offset-2 hover:text-foreground" href={`https://github.com/${githubHandle.trim().replace(/^@/, "")}`} target="_blank" rel="noreferrer">public GitHub bio</a>, then submit your handle. The same action rechecks your bio later.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <code className="min-w-0 flex-1 px-3 py-2 bg-background border border-foreground/10 text-xs font-mono break-all select-all">{data.githubProof}</code>
                      <div className="flex gap-2 flex-1 sm:max-w-sm">
                        <Label className="sr-only" htmlFor="connection-github-handle">GitHub username</Label>
                        <Input id="connection-github-handle" value={githubHandle} onChange={(event) => setGithubHandle(event.target.value)} placeholder="GitHub username" maxLength={50} />
                        <Button size="sm" type="submit" disabled={!githubHandle.trim() || busyKey}>
                          {busy === "github" ? <Loader2 className="h-4 w-4 animate-spin" /> : account.canRefresh ? "Refresh" : "Verify"}
                        </Button>
                      </div>
                    </div>
                  </form>
                )}

                {provider === "email" && (account.canConnect || account.canRefresh) && (
                  <div className="ml-0 sm:ml-12 mt-3">
                    {!user?.emailVerified ? (
                      <div className="border border-amber-500/20 bg-amber-500/5 p-3 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                        <p className="text-xs text-muted-foreground">Verify your email first to use it as a login method. Verification is optional for dashboard access.</p>
                        <Button size="sm" variant="outline" onClick={onVerifyEmail}>Verify email</Button>
                      </div>
                    ) : (
                      <form onSubmit={connectEmail} className="grid gap-3 sm:grid-cols-2 p-3 border border-foreground/5 bg-foreground/[0.015]">
                        <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <p className="text-xs text-muted-foreground">
                            {account.status === "connected"
                              ? "Change your email password. Your current password is required. Keep at least one sign-in method connected."
                              : "For your first email password, verify this same email within the last 10 minutes, then add the password. Keep at least one sign-in method connected."}
                          </p>
                          {account.status !== "connected" && (
                            <Button size="sm" type="button" variant="outline" onClick={onVerifyEmail} className="shrink-0">
                              Verify email now
                            </Button>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="connection-password" className="text-[10px] uppercase tracking-wider">New password</Label>
                          <Input id="connection-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={12} maxLength={72} placeholder="At least 12 characters" />
                        </div>
                        {account.status === "connected" ? (
                          <div className="space-y-1.5">
                            <Label htmlFor="connection-current-password" className="text-[10px] uppercase tracking-wider">Current password</Label>
                            <Input id="connection-current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required placeholder="Required to change password" />
                          </div>
                        ) : <div className="flex items-end text-[10px] text-muted-foreground">Maximum 72 UTF-8 bytes.</div>}
                        <Button size="sm" type="submit" disabled={busyKey || password.length < 12 || new TextEncoder().encode(password).length > 72 || (account.status === "connected" && !currentPassword)} className="sm:col-span-2 justify-self-start">
                          {busy === "email" ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <KeyRound className="h-4 w-4 mr-1.5" />}
                          Add email login
                        </Button>
                      </form>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {actionError && (
        <p role="alert" className="mt-4 flex items-start gap-2 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" /> {actionError}
        </p>
      )}
    </section>
  );
}
