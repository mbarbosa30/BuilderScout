import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2, User, Twitter, Github, Mail, CheckCircle2 } from "lucide-react";

export default function OnboardingPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [displayName, setDisplayName] = useState(
    user?.builder?.displayName && !isWalletDerived(user.builder.displayName, user.walletAddress)
      ? user.builder.displayName
      : ""
  );
  const [twitterHandle, setTwitterHandle] = useState(user?.builder?.twitterHandle || "");
  const [githubHandle, setGithubHandle] = useState(user?.builder?.githubHandle || "");
  const [email, setEmail] = useState(user?.email || "");
  const [verificationCode, setVerificationCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSkipping, setIsSkipping] = useState(false);
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [emailVerified, setEmailVerified] = useState(user?.emailVerified || false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function handleSendCode() {
    if (!email.trim()) {
      setErrors((prev) => ({ ...prev, email: "Email is required" }));
      return;
    }
    setIsSendingCode(true);
    setErrors((prev) => ({ ...prev, email: "" }));
    try {
      const res = await fetch("/api/auth/send-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to send code");
      setCodeSent(true);
      toast({ title: "Code sent", description: `Check ${email.trim()} for your verification code` });
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        email: err instanceof Error ? err.message : "Failed to send code",
      }));
    } finally {
      setIsSendingCode(false);
    }
  }

  async function handleVerifyCode() {
    if (!verificationCode.trim() || verificationCode.length !== 6) {
      setErrors((prev) => ({ ...prev, email: "Enter the 6-digit code" }));
      return;
    }
    setIsVerifying(true);
    setErrors((prev) => ({ ...prev, email: "" }));
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code: verificationCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to verify");
      setEmailVerified(true);
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      toast({ title: "Email verified", description: "Your email has been verified successfully" });
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        email: err instanceof Error ? err.message : "Failed to verify code",
      }));
    } finally {
      setIsVerifying(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const body: Record<string, string> = {};
      if (displayName.trim()) body.displayName = displayName.trim();
      if (twitterHandle.trim()) body.twitterHandle = twitterHandle.trim().replace(/^@/, "");
      if (githubHandle.trim()) body.githubHandle = githubHandle.trim().replace(/^@/, "");

      if (Object.keys(body).length > 0) {
        const res = await fetch("/api/builder/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(body),
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || "Failed to update profile");
        }
      }

      const dismissalSaved = await saveDismissal();
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] }).catch(() => {});
      toast({
        title: Object.keys(body).length ? "Profile details saved" : "Setup skipped",
        description: dismissalSaved
          ? "You can update your details later from your profile."
          : "Your account is ready. Setup may appear again next time; you can finish it from your profile.",
      });
      setLocation("/portal");
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Something went wrong",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function saveDismissal(): Promise<boolean> {
    try {
      const response = await fetch("/api/builder/onboarding/dismiss", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: "{}",
      });
      if (!response.ok) return false;
      return true;
    } catch {
      return false;
    }
  }

  async function handleSkip() {
    setIsSkipping(true);
    try {
      const saved = await saveDismissal();
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] }).catch(() => {});
      if (!saved) {
        toast({
          title: "Setup skipped",
          description: "Your account is ready. You can edit your profile later; this invitation may appear again.",
        });
      }
    } catch {
      toast({
        title: "Setup skipped",
        description: "Your account is ready. You can edit your profile later; this invitation may appear again.",
      });
    } finally {
      setLocation("/portal");
      setIsSkipping(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md bg-transparent border-foreground/5" data-testid="card-onboarding">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold" data-testid="text-onboarding-title">
            Add optional profile details
          </CardTitle>
          <CardDescription data-testid="text-onboarding-description">
            Add a private contact email, an X username, or a GitHub username if you want. Nothing here is required to use BuilderScout, and you can skip now and finish later from your profile.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="displayName" className="flex items-center gap-2">
                <User className="h-4 w-4" />
                Display Name <span className="text-xs text-muted-foreground font-normal">(optional)</span>
              </Label>
              <Input
                id="displayName"
                data-testid="input-display-name"
                placeholder="Your name or username"
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  if (errors.displayName) setErrors((prev) => ({ ...prev, displayName: "" }));
                }}
                maxLength={100}
              />
              <p className="text-xs text-muted-foreground">
                This is the public name on your builder profile. Leave it blank to keep your current name.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="email" className="flex items-center gap-2">
                <Mail className="h-4 w-4" />
                Contact email <span className="text-xs text-muted-foreground font-normal">(optional and private)</span>
              </Label>
              <p className="text-xs text-muted-foreground">
                Never shown on your public profile. Verify it to use as a backup login or for campaign checks.
              </p>
              {emailVerified ? (
                <div className="flex items-center gap-2 px-3 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded text-sm" data-testid="text-email-verified">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span className="text-emerald-400 font-mono text-xs">{email}</span>
                  <span className="text-emerald-500/60 text-xs ml-auto">Verified</span>
                </div>
              ) : codeSent ? (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    Code sent to <span className="font-mono text-foreground">{email}</span>
                  </p>
                  <div className="flex gap-2">
                    <Input
                      id="verificationCode"
                      data-testid="input-verification-code"
                      placeholder="6-digit code"
                      value={verificationCode}
                      onChange={(e) => {
                        const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                        setVerificationCode(v);
                        if (errors.email) setErrors((prev) => ({ ...prev, email: "" }));
                      }}
                      maxLength={6}
                      className="font-mono tracking-[0.3em] text-center"
                    />
                    <Button
                      type="button"
                      onClick={handleVerifyCode}
                      disabled={verificationCode.length !== 6 || isVerifying}
                      data-testid="button-verify-code"
                      className="shrink-0"
                    >
                      {isVerifying ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify"}
                    </Button>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setCodeSent(false); setVerificationCode(""); }}
                    className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                    data-testid="button-change-email"
                  >
                    Change email or resend code
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Input
                    id="email"
                    data-testid="input-email"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors((prev) => ({ ...prev, email: "" }));
                    }}
                  />
                  <Button
                    type="button"
                    onClick={handleSendCode}
                    disabled={!email.trim() || isSendingCode}
                    data-testid="button-send-code"
                    variant="outline"
                    className="shrink-0"
                  >
                    {isSendingCode ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send Code"}
                  </Button>
                </div>
              )}
              {errors.email && (
                <p className="text-sm text-destructive" data-testid="text-error-email">
                  {errors.email}
                </p>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-sm font-medium mb-1">Social Handles</p>
                <p className="text-xs text-muted-foreground">
                    These usernames are public. X is self-declared; adding a GitHub username does not verify ownership. You can prove GitHub ownership later in Connected accounts.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="twitterHandle" className="flex items-center gap-2">
                  <Twitter className="h-4 w-4" />
                  X username <span className="text-xs text-muted-foreground font-normal">(self-declared)</span>
                </Label>
                <Input
                  id="twitterHandle"
                  data-testid="input-twitter-handle"
                  placeholder="@username"
                  value={twitterHandle}
                  onChange={(e) => {
                    setTwitterHandle(e.target.value);
                    if (errors.social) setErrors((prev) => ({ ...prev, social: "" }));
                  }}
                  maxLength={50}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="githubHandle" className="flex items-center gap-2">
                  <Github className="h-4 w-4" />
                  GitHub username <span className="text-xs text-muted-foreground font-normal">(verification available)</span>
                </Label>
                <Input
                  id="githubHandle"
                  data-testid="input-github-handle"
                  placeholder="username"
                  value={githubHandle}
                  onChange={(e) => {
                    setGithubHandle(e.target.value);
                    if (errors.social) setErrors((prev) => ({ ...prev, social: "" }));
                  }}
                  maxLength={50}
                />
              </div>

            </div>

            <Button
              type="submit"
              className="w-full"
                disabled={isSubmitting || isSkipping}
              data-testid="button-submit-onboarding"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save details & continue"
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full text-muted-foreground"
              onClick={() => void handleSkip()}
              disabled={isSubmitting || isSkipping}
              data-testid="button-skip-onboarding"
            >
              {isSkipping ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Skipping...</> : "Skip — I’ll do this later"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function isWalletDerived(name: string, wallet: string | null | undefined): boolean {
  if (!name) return true;
  const truncatedPattern = /^0x[a-f0-9]{4}\.\.\.[a-f0-9]{4}$/i;
  const shortHexPattern = /^0x[a-f0-9]{6,10}$/i;
  if (truncatedPattern.test(name) || shortHexPattern.test(name)) return true;
  if (wallet && name.toLowerCase() === wallet.toLowerCase()) return true;
  return false;
}
