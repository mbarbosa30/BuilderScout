import { Switch, Route, Redirect } from "wouter";
import React, { useState, useEffect, useRef, Suspense } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider } from "wagmi";
import { wagmiConfig } from "./lib/web3";
import { OnchainKitProvider } from "@coinbase/onchainkit";
import { base } from "wagmi/chains";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/use-auth";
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

  if (isLoading) {
    return (
      <Switch>
        <Route path="/scout" component={LazyScout} />
        <Route path="/whitepaper" component={LazyWhitepaper} />
        <Route path="/faq" component={LazyFaq} />
        <Route path="/how-it-works" component={LazyHowItWorks} />
        <Route path="/analytics"><Redirect to="/market" /></Route>
        <Route path="/market" component={LazyTalentMarket} />
        <Route path="/builder/:id" component={LazyBuilderProfile} />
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
        <Route path="/scout" component={LazyScout} />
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
        <Route path="/scout" component={LazyScout} />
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
        <Route path="/scout" component={LazyScout} />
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
      <Route path="/scout" component={LazyScout} />
      <Route path="/whitepaper" component={LazyWhitepaper} />
      <Route path="/faq" component={LazyFaq} />
      <Route path="/how-it-works" component={LazyHowItWorks} />
      <Route path="/analytics"><Redirect to="/market" /></Route>
      <Route path="/market" component={LazyTalentMarket} />
      <Route path="/builder/:id" component={LazyBuilderProfile} />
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
            <Router />
          </TooltipProvider>
        </OnchainKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

export default App;
