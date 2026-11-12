import { Switch, Route, Redirect, useLocation } from "wouter";
import React, { useState, useEffect, useRef, Suspense, Component } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/use-auth";
import NotFound from "@/pages/not-found";
const Landing = React.lazy(() => import("@/pages/landing"));
const WalletRuntime = React.lazy(() => import("@/components/wallet-runtime"));
const WalletAuthGate = React.lazy(() => import("@/components/wallet-auth-gate"));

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
const MigrationPage = React.lazy(() => import("@/pages/migration"));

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

const AuthGate = React.lazy(() => import("@/components/wallet-auth-gate"));

function Router() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [location] = useLocation();
  const isAuthGatedRoute =
    location === "/portal" || location.startsWith("/portal/") ||
    location === "/admin" || location.startsWith("/admin/") ||
    location === "/onboarding" || location.startsWith("/onboarding/");

  const LazyLanding = () => (
    <Suspense fallback={<LazyFallback />}>
      <Landing />
    </Suspense>
  );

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

  const LazyMigration = () => (
    <Suspense fallback={<LazyFallback />}>
      <MigrationPage />
    </Suspense>
  );

  // Public pages should not wait for the session-store lookup. If PostgreSQL
  // is slow or reconnecting, keep the public site available while auth resolves.
  if (isLoading && isAuthGatedRoute) {
    return (
      <Switch>
        <Route path="/migration" component={LazyMigration} />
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
        <Route path="/migration" component={LazyMigration} />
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

  if (isAuthenticated && user?.role === 'builder') {
    return (
      <Switch>
        <Route path="/migration" component={LazyMigration} />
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
          <Suspense fallback={<LazyFallback />}><OnboardingPage /></Suspense>
        </Route>
        <Route path="/admin">
          <Redirect to="/portal" />
        </Route>
        <Route path="/portal">
          <Suspense fallback={<LazyFallback />}>
            <BuilderPortal />
          </Suspense>
        </Route>
        <Route path="/" component={LazyLanding} />
        <Route component={NotFound} />
      </Switch>
    );
  }

  return (
    <Switch>
      <Route path="/migration" component={LazyMigration} />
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
          <Suspense fallback={<LazyFallback />}>
            <WalletAuthGate>
              <BuilderPortal />
            </WalletAuthGate>
          </Suspense>
      </Route>
        <Route path="/admin" component={LazyLanding} />
        <Route path="/" component={LazyLanding} />
      <Route component={NotFound} />
    </Switch>
  );
}

function AppContent() {
  const [location] = useLocation();
  const { user, isAuthenticated } = useAuth();
  const walletRoute = ["/market", "/scout", "/portal", "/admin", "/onboarding"]
    .some(path => location === path || location.startsWith(`${path}/`));
  const adminDashboard = location === "/" && isAuthenticated && user?.role === "admin";
  const router = <ErrorBoundary><Router /></ErrorBoundary>;

  return (
    <TooltipProvider>
      <GridOverlay />
      <Toaster />
      {walletRoute || adminDashboard ? (
        <Suspense fallback={<LazyFallback />}>
          <WalletRuntime>{router}</WalletRuntime>
        </Suspense>
      ) : router}
    </TooltipProvider>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppContent />
    </QueryClientProvider>
  );
}

export default App;
