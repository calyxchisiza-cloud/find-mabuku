import { lazy, Suspense, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthSync } from "@/components/auth/AuthSync";
import NotFound from "@/pages/NotFound";
import { Route, Switch, useLocation } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import LibraryPage from "./pages/Library";
import ProgrammesPage from "./pages/Programmes";
import AiLabPage from "./pages/AiLab";
import HowItWorksPage from "./pages/HowItWorks";
import DevelopersPage from "./pages/Developers";
import PrivacyPage from "./pages/Privacy";
import TermsPage from "./pages/Terms";
import AboutPage from "./pages/About";
import { CookieConsent } from "./components/site/CookieConsent";
import { AdMomentHost } from "./components/site/AdMoment";
import SignInPage from "./pages/SignIn";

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

function Router() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-paper text-muted"><Loader2 className="animate-spin" /></div>}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/library" component={LibraryPage} />
        <Route path="/programmes" component={ProgrammesPage} />
        <Route path="/read/:kind/:id" component={ReaderPage} />
        <Route path="/ai-lab" component={AiLabPage} />
        <Route path="/how-it-works" component={HowItWorksPage} />
        <Route path="/developers" component={DevelopersPage} />
        <Route path="/privacy" component={PrivacyPage} />
        <Route path="/terms" component={TermsPage} />
        <Route path="/about" component={AboutPage} />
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
          <Toaster />
          <Router />
          <CookieConsent />
          <AdMomentHost />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
