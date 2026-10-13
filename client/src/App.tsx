import { Switch, Route, Redirect } from "wouter";
import React, { useState, useEffect, useRef, Suspense, Component } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider, useAccount } from "wagmi";
import { wagmiConfig } from "./lib/web3";
import { OnchainKitProvider } from "@coinbase/onchainkit";
import { base } from "wagmi/chains";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/use-auth";
import { useSiweSignIn } from "@/hooks/use-siwe-sign-in";
import { useAppKit } from "@reown/appkit/react";
import NotFound from "@/pages/not-found";
import Landing from "@/pages/landing";

const Dashboard = React.lazy(() => import("@/pages/dashboard"));
const ScoutPage = React.lazy(() => import("@/pages/scout"));
import { Loader2 } from "lucide-react";

const BuilderPortal = React.lazy(() => import("@/pages/builder-portal"));
const TalentMarketPage = React.lazy(() => import("@/pages/talent-market"));
const BuilderProfilePage = React.lazy(() => import("@/pages/builder-profile"));
const WhitepaperPage = React.lazy(() => import("@/pages/whitepaper"));
const FaqPage = React.lazy(() => import("@/pages/faq"));
const HowItWorksPage = React.lazy(() => import("@/pages/how-it-works"));
const OnboardingPage = React.lazy(() => import("@/pages/onboarding"));
const SynthesisPage = React.lazy(() => import("@/pages/synthesis"));
const IntelligencePage = React.lazy(() => import("@/pages/intelligence"));
const DevelopersPage = React.lazy(() => import("@/pages/developers"));

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          data-testid="error-boundary-fallback"
          className="min-h-screen flex items-center justify-center bg-background"
        >
          <div className="flex flex-col items-center gap-6 max-w-md text-center px-6">
            <div className="rounded-full bg-emerald-400/10 p-4">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-10 w-10 text-emerald-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"
                />
              </svg>
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-semibold text-foreground">Something went wrong</h1>
              <p className="text-sm text-muted-foreground">
                An unexpected error occurred while rendering this page. You can try again or go back to the home page.
              </p>
            </div>
            <div className="flex gap-3">
              <button
                data-testid="error-boundary-try-again"
                onClick={this.handleReset}
                className="px-4 py-2 rounded-lg bg-emerald-400 text-black text-sm font-medium hover:bg-emerald-300 transition-colors"
              >
                Try again
              </button>
              <a
                data-testid="error-boundary-go-home"
                href="/"
                className="px-4 py-2 rounded-lg border border-border text-sm font-medium text-foreground hover:bg-muted transition-colors"
              >
                Go home
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const GRID_DARK = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48'%3E%3Cpath d='M 48 0 L 0 0 0 48' fill='none' stroke='rgba(255,255,255,0.03)' stroke-width='1'/%3E%3C/svg%3E\")";
const GRID_LIGHT = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48'%3E%3Cpath d='M 48 0 L 0 0 0 48' fill='none' stroke='rgba(0,0,0,0.025)' stroke-width='1'/%3E%3C/svg%3E\")";

function GridOverlay() {
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains("dark"));
  const ref = useRef<HTMLDivElement>(null);
  const rafId = useRef(0);

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains("dark"));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onScroll = () => {
      cancelAnimationFrame(rafId.current);
      rafId.current = requestAnimationFrame(() => {
        if (ref.current) {
          ref.current.style.backgroundPositionY = `${window.scrollY * -0.3}px`;
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(rafId.current);
    };
  }, []);

  return (
    <div
      ref={ref}
      className="fixed inset-0 pointer-events-none"
      style={{
        zIndex: 0,
        backgroundImage: isDark ? GRID_DARK : GRID_LIGHT,
        backgroundSize: "48px 48px",
      }}
    />
  );
}

function LazyFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
    </div>
  );
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const { isConnected, connector } = useAccount();
  const { isAuthenticated } = useAuth();
  const { open: openAppKit } = useAppKit();
  const { signIn, isSigning, error: siweError } = useSiweSignIn();
  const attemptedRef = useRef(false);

  useEffect(() => {
    if (isConnected && connector && !isAuthenticated && !isSigning && !attemptedRef.current) {
      attemptedRef.current = true;
      const timer = setTimeout(() => {
        signIn().catch(() => {});
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [isConnected, connector, isAuthenticated, isSigning, signIn]);

  useEffect(() => {
    if (!isConnected) {
      attemptedRef.current = false;
    }
  }, [isConnected]);

  if (isConnected && isAuthenticated) {
    return <>{children}</>;
  }

  if (isConnected && isSigning) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background" data-testid="auth-gate-signing">
        <div className="flex flex-col items-center gap-6 max-w-sm text-center px-6">
          <div className="rounded-full bg-emerald-400/10 p-4">
            <Loader2 className="h-10 w-10 text-emerald-400 animate-spin" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold text-foreground font-mono">
              Sign in with your wallet
            </h1>
            <p className="text-sm text-muted-foreground">
              Please approve the signature request in your wallet.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (isConnected && siweError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background" data-testid="auth-gate-error">
        <div className="flex flex-col items-center gap-6 max-w-sm text-center px-6">
          <div className="rounded-full bg-red-400/10 p-4">
            <Loader2 className="h-10 w-10 text-red-400" style={{ animation: "none" }} />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold text-foreground font-mono">
              Sign-in failed
            </h1>
            <p className="text-sm text-muted-foreground">
              {siweError}
            </p>
          </div>
          <button
            onClick={() => { attemptedRef.current = false; signIn().catch(() => {}); }}
            className="px-6 py-2.5 bg-emerald-400 text-black font-mono text-sm font-medium hover:bg-emerald-300 transition-colors cursor-pointer"
            data-testid="button-auth-retry"
          >
            Try Again
          </button>
          <a href="/" className="font-mono text-xs text-muted-foreground hover:text-foreground transition-colors" data-testid="link-auth-home">
            Back to home
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background" data-testid="auth-gate-prompt">
      <div className="flex flex-col items-center gap-6 max-w-sm text-center px-6">
        <div className="rounded-full bg-emerald-400/10 p-4">
          <Loader2 className="h-10 w-10 text-emerald-400" style={{ animation: "none" }} />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-semibold text-foreground font-mono">
            Connect your wallet
          </h1>
          <p className="text-sm text-muted-foreground">
            Connect your wallet to access your builder dashboard.
          </p>
        </div>
        <button
          onClick={() => openAppKit()}
          className="px-6 py-2.5 bg-emerald-400 text-black font-mono text-sm font-medium hover:bg-emerald-300 transition-colors cursor-pointer"
          data-testid="button-auth-connect"
        >
          Connect Wallet
        </button>
        <a href="/" className="font-mono text-xs text-muted-foreground hover:text-foreground transition-colors" data-testid="link-auth-home">
          Back to home
        </a>
      </div>
    </div>
  );
}

function Router() {
  const { user, isAuthenticated, isLoading } = useAuth();

  const LazyScout = () => (
    <Suspense fallback={<LazyFallback />}>
      <ScoutPage />
    </Suspense>
  );

  const LazyDashboard = () => (
    <Suspense fallback={<LazyFallback />}>
      <Dashboard />
    </Suspense>
  );

  const LazyTalentMarket = () => (
    <Suspense fallback={<LazyFallback />}>
      <TalentMarketPage />
    </Suspense>
  );

  const LazyBuilderProfile = () => (
    <Suspense fallback={<LazyFallback />}>
      <BuilderProfilePage />
    </Suspense>
  );

  const LazyWhitepaper = () => (
    <Suspense fallback={<LazyFallback />}>
      <WhitepaperPage />
    </Suspense>
  );

  const LazyFaq = () => (
    <Suspense fallback={<LazyFallback />}>
      <FaqPage />
    </Suspense>
  );

  const LazyHowItWorks = () => (
    <Suspense fallback={<LazyFallback />}>
      <HowItWorksPage />
    </Suspense>
  );

  const LazySynthesis = () => (
    <Suspense fallback={<LazyFallback />}>
      <SynthesisPage />
    </Suspense>
  );

  const LazyIntelligence = () => (
    <Suspense fallback={<LazyFallback />}>
      <IntelligencePage />
    </Suspense>
  );

  const LazyDevelopers = () => (
    <Suspense fallback={<LazyFallback />}>
      <DevelopersPage />
    </Suspense>
  );

  if (isLoading) {
    return (
      <Switch>
        <Route path="/developers" component={LazyDevelopers} />
        <Route path="/scout" component={LazyScout} />
        <Route path="/synthesis" component={LazySynthesis} />
        <Route path="/intelligence" component={LazyIntelligence} />
        <Route path="/whitepaper" component={LazyWhitepaper} />
        <Route path="/faq" component={LazyFaq} />
        <Route path="/how-it-works" component={LazyHowItWorks} />
        <Route path="/analytics"><Redirect to="/market" /></Route>
        <Route path="/market" component={LazyTalentMarket} />
        <Route path="/builder/:id" component={LazyBuilderProfile} />
        <Route path="/portal">
          <LazyFallback />
        </Route>
        <Route path="/admin">
          <LazyFallback />
        </Route>
        <Route>
          <LazyFallback />
        </Route>
      </Switch>
    );
  }

  if (isAuthenticated && user?.role === 'admin') {
    return (
      <Switch>
        <Route path="/developers" component={LazyDevelopers} />
        <Route path="/scout" component={LazyScout} />
        <Route path="/synthesis" component={LazySynthesis} />
        <Route path="/intelligence" component={LazyIntelligence} />
        <Route path="/whitepaper" component={LazyWhitepaper} />
        <Route path="/faq" component={LazyFaq} />
        <Route path="/how-it-works" component={LazyHowItWorks} />
        <Route path="/analytics"><Redirect to="/market" /></Route>
        <Route path="/market" component={LazyTalentMarket} />
        <Route path="/builder/:id" component={LazyBuilderProfile} />
        <Route path="/admin" component={LazyDashboard} />
        <Route path="/" component={LazyDashboard} />
        <Route component={NotFound} />
      </Switch>
    );
  }

  if (isAuthenticated && user?.role === 'builder' && user?.needsOnboarding) {
    return (
      <Switch>
        <Route path="/developers" component={LazyDevelopers} />
        <Route path="/scout" component={LazyScout} />
        <Route path="/synthesis" component={LazySynthesis} />
        <Route path="/intelligence" component={LazyIntelligence} />
        <Route path="/whitepaper" component={LazyWhitepaper} />
        <Route path="/faq" component={LazyFaq} />
        <Route path="/how-it-works" component={LazyHowItWorks} />
        <Route path="/analytics"><Redirect to="/market" /></Route>
        <Route path="/market" component={LazyTalentMarket} />
        <Route path="/builder/:id" component={LazyBuilderProfile} />
        <Route path="/onboarding">
          <Suspense fallback={<LazyFallback />}>
            <OnboardingPage />
          </Suspense>
        </Route>
        <Route>
          <Redirect to="/onboarding" />
        </Route>
      </Switch>
    );
  }

  if (isAuthenticated && user?.role === 'builder') {
    return (
      <Switch>
        <Route path="/developers" component={LazyDevelopers} />
        <Route path="/scout" component={LazyScout} />
        <Route path="/synthesis" component={LazySynthesis} />
        <Route path="/intelligence" component={LazyIntelligence} />
        <Route path="/whitepaper" component={LazyWhitepaper} />
        <Route path="/faq" component={LazyFaq} />
        <Route path="/how-it-works" component={LazyHowItWorks} />
        <Route path="/analytics"><Redirect to="/market" /></Route>
        <Route path="/market" component={LazyTalentMarket} />
        <Route path="/builder/:id" component={LazyBuilderProfile} />
        <Route path="/onboarding"><Redirect to="/portal" /></Route>
        <Route path="/admin">
          <Redirect to="/portal" />
        </Route>
        <Route path="/portal">
          <Suspense fallback={<LazyFallback />}>
            <BuilderPortal />
          </Suspense>
        </Route>
        <Route path="/" component={Landing} />
        <Route component={NotFound} />
      </Switch>
    );
  }

  return (
    <Switch>
      <Route path="/developers" component={LazyDevelopers} />
      <Route path="/scout" component={LazyScout} />
      <Route path="/synthesis" component={LazySynthesis} />
      <Route path="/intelligence" component={LazyIntelligence} />
      <Route path="/whitepaper" component={LazyWhitepaper} />
      <Route path="/faq" component={LazyFaq} />
      <Route path="/how-it-works" component={LazyHowItWorks} />
      <Route path="/analytics"><Redirect to="/market" /></Route>
      <Route path="/market" component={LazyTalentMarket} />
      <Route path="/builder/:id" component={LazyBuilderProfile} />
      <Route path="/portal">
        <AuthGate>
          <Suspense fallback={<LazyFallback />}>
            <BuilderPortal />
          </Suspense>
        </AuthGate>
      </Route>
      <Route path="/admin" component={Landing} />
      <Route path="/" component={Landing} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <OnchainKitProvider chain={base}>
            <TooltipProvider>
              <GridOverlay />
              <Toaster />
              <ErrorBoundary>
                <Router />
              </ErrorBoundary>
            </TooltipProvider>
        </OnchainKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

export default App;
