import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2, User, Twitter, Github } from "lucide-react";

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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!displayName.trim()) {
      newErrors.displayName = "Display name is required";
    }
    if (!twitterHandle.trim() && !githubHandle.trim()) {
      newErrors.social = "At least one social handle (X/Twitter or GitHub) is required";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const body: Record<string, string> = { displayName: displayName.trim() };
      if (twitterHandle.trim()) body.twitterHandle = twitterHandle.trim().replace(/^@/, "");
      if (githubHandle.trim()) body.githubHandle = githubHandle.trim().replace(/^@/, "");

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

      await queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      toast({ title: "Profile updated", description: "Welcome to BuilderScout!" });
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

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md bg-transparent border-foreground/5" data-testid="card-onboarding">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold" data-testid="text-onboarding-title">
            Complete Your Profile
          </CardTitle>
          <CardDescription data-testid="text-onboarding-description">
            Tell us a bit about yourself to get started on BuilderScout
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="displayName" className="flex items-center gap-2">
                <User className="h-4 w-4" />
                Display Name <span className="text-destructive">*</span>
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
              {errors.displayName && (
                <p className="text-sm text-destructive" data-testid="text-error-display-name">
                  {errors.displayName}
                </p>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-sm font-medium mb-1">Social Handles</p>
                <p className="text-xs text-muted-foreground">
                  Provide at least one social handle so others can find you
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="twitterHandle" className="flex items-center gap-2">
                  <Twitter className="h-4 w-4" />
                  X / Twitter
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
                  GitHub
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

              {errors.social && (
                <p className="text-sm text-destructive" data-testid="text-error-social">
                  {errors.social}
                </p>
              )}
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={isSubmitting}
              data-testid="button-submit-onboarding"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Continue to BuilderScout"
              )}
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
