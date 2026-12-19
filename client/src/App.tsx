import { lazy, Suspense, useEffect, useLayoutEffect } from "react";
import { Loader2 } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthSync } from "@/components/auth/AuthSync";
import { DeviceRegistrar } from "@/components/auth/DeviceRegistrar";
import NotFound from "@/pages/NotFound";
import { Route, Switch, useLocation } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import LibraryPage from "./pages/Library";
import { CookieConsent } from "./components/site/CookieConsent";
import { PromoNudges } from "./components/site/PromoNudges";
import { AdMomentHost } from "./components/site/AdMoment";

// Only the landing page and the library ship in the first bundle; the rest
// load on demand so a phone on a slow connection gets the shelf sooner.
const ProgrammesPage = lazy(() => import("./pages/Programmes"));
const PublishersPage = lazy(() => import("./pages/Publishers"));
const PublisherProfilePage = lazy(() => import("./pages/PublisherProfile"));
const AiLabPage = lazy(() => import("./pages/AiLab"));
const HowItWorksPage = lazy(() => import("./pages/HowItWorks"));
const DevelopersPage = lazy(() => import("./pages/Developers"));
const PrivacyPage = lazy(() => import("./pages/Privacy"));
const TermsPage = lazy(() => import("./pages/Terms"));
const AboutPage = lazy(() => import("./pages/About"));
const SupportPage = lazy(() => import("./pages/Support"));
const SignInPage = lazy(() => import("./pages/SignIn"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Admin = lazy(() => import("./pages/Admin"));
const Account = lazy(() => import("./pages/Account"));
const ReaderPage = lazy(() => import("./pages/Reader"));

function ShopRedirect() {
  const [, navigate] = useLocation();
  useEffect(() => {
    navigate("/library?price=sale", { replace: true });
  }, [navigate]);
  return null;
}

/** Strip a trailing slash for route matching on the first paint (phones often
 * open shared links as `/support/`). Updating the URL happens in layout so the
 * address bar catches up without a 404 flash. */
function useCanonicalPath() {
  const [location, setLocation] = useLocation();
  const normalized =
    location.length > 1 && location.endsWith("/")
      ? location.replace(/\/+$/, "") || "/"
      : location;

  useLayoutEffect(() => {
    if (normalized !== location) {
      setLocation(normalized, { replace: true });
    }
  }, [location, normalized, setLocation]);

  return normalized;
}

function Router() {
  const path = useCanonicalPath();
  return (
    <Suspense fallback={<div className="flex min-h-[60vh] items-center justify-center bg-paper text-muted"><Loader2 className="animate-spin" /></div>}>
      <Switch location={path}>
        <Route path="/" component={Home} />
        <Route path="/library" component={LibraryPage} />
        <Route path="/programmes" component={ProgrammesPage} />
        <Route path="/publishers" component={PublishersPage} />
        <Route path="/publishers/u/:id" component={PublisherProfilePage} />
        <Route path="/publishers/c/:name" component={PublisherProfilePage} />
        <Route path="/read/:kind/:id" component={ReaderPage} />
        <Route path="/ai-lab" component={AiLabPage} />
        <Route path="/how-it-works" component={HowItWorksPage} />
        <Route path="/developers" component={DevelopersPage} />
        <Route path="/privacy" component={PrivacyPage} />
        <Route path="/terms" component={TermsPage} />
        <Route path="/about" component={AboutPage} />
        <Route path="/support" component={SupportPage} />
        <Route path="/donate" component={SupportPage} />
        <Route path="/shop" component={ShopRedirect} />
        <Route path="/signin" component={SignInPage} />
        <Route path="/account" component={Account} />
        <Route path="/dashboard" component={Dashboard} />
        <Route path="/admin" component={Admin} />
        <Route path="/404" component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <AuthSync />
          <DeviceRegistrar />
          <Toaster />
          <Router />
          <CookieConsent />
          <PromoNudges />
          <AdMomentHost />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
