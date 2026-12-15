import React, { useEffect, useState } from 'react';
import { CalendarCheck, Compass, Home, MessageSquare } from 'lucide-react';
import type { WebsiteConfig } from '../../utils/websiteCatalog';
import { AboutPage } from './AboutPage';
import { ProfitCalculatorPage } from './ProfitCalculatorPage';
import { ContactPage } from './ContactPage';
import { EnquiryModal } from './EnquiryModal';
import { HomePage } from './HomePage';
import { PackagesPage } from './PackagesPage';
import { WebsiteFooter } from './WebsiteFooter';
import { WebsiteHeader, type PublicPage } from './WebsiteHeader';
import { MobileInstallBanner } from '../../pwa/PWAInstallPrompt';

interface SamriddhiWebsiteProps {
  websiteConfig: WebsiteConfig;
  onOpenBookingApp: () => void;
  onOpenEmulator?: () => void;
}

const CALCULATOR_PATH = '/profit-calculator';

function pageFromPath(pathname: string): PublicPage {
  if (pathname.startsWith(CALCULATOR_PATH)) return 'calculator';
  if (pathname.startsWith('/packages')) return 'packages';
  if (pathname.startsWith('/about')) return 'about';
  if (pathname.startsWith('/contact')) return 'contact';
  return 'home';
}

function pathForPage(page: PublicPage): string {
  if (page === 'home') return '/';
  if (page === 'calculator') return CALCULATOR_PATH;
  return `/${page}`;
}

export const SamriddhiWebsite: React.FC<SamriddhiWebsiteProps> = ({
  websiteConfig,
  onOpenBookingApp,
  onOpenEmulator,
}) => {
  const [currentPage, setCurrentPage] = useState<PublicPage>(() =>
    pageFromPath(window.location.pathname)
  );
  const [enquiryModalOpen, setEnquiryModalOpen] = useState(false);
  const [selectedPackageTitle, setSelectedPackageTitle] = useState('');

  useEffect(() => {
    const onPopState = () => {
      setCurrentPage(pageFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (page: PublicPage) => {
    setCurrentPage(page);
    const nextPath = pathForPage(page);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  };

  const openEnquiryFor = (packageTitle: string) => {
    setSelectedPackageTitle(packageTitle);
    setEnquiryModalOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--st-canvas)] text-slate-900">
      <WebsiteHeader
        currentPage={currentPage}
        contactPhone={websiteConfig.siteMeta.contactPhone}
        onNavigate={navigate}
        onBookNow={onOpenBookingApp}
        onOpenEmulator={onOpenEmulator}
        onPlanTrip={() => openEnquiryFor('Custom Family India Tour')}
      />

      <main className="flex-1">
        {currentPage === 'home' && (
          <HomePage
            websiteConfig={websiteConfig}
            onNavigate={navigate}
            onEnquirePackage={openEnquiryFor}
          />
        )}
        {currentPage === 'packages' && (
          <PackagesPage
            packages={websiteConfig.packages}
            onEnquirePackage={openEnquiryFor}
          />
        )}
        {currentPage === 'about' && (
          <AboutPage
            onEnquire={openEnquiryFor}
            onBookNow={onOpenBookingApp}
          />
        )}
        {currentPage === 'contact' && (
          <ContactPage
            websiteConfig={websiteConfig}
            onBookNow={onOpenBookingApp}
          />
        )}
        {currentPage === 'calculator' && (
          <ProfitCalculatorPage />
        )}
      </main>

      <div className="pb-32 lg:pb-0">
        <WebsiteFooter
          websiteConfig={websiteConfig}
          onNavigate={navigate}
          onBookNow={onOpenBookingApp}
          onSelectDestination={(dest) => {
            navigate('packages');
            openEnquiryFor(dest);
          }}
        />
      </div>

      {/* Mobile & Tablet App Bottom Navigation */}
      <nav
        aria-label="Mobile app navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 flex flex-col justify-center items-center bg-[var(--st-canvas)]/95 backdrop-blur-md border-t border-amber-900/15 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div className="w-full flex items-center justify-center gap-1">
          <button
            type="button"
            onClick={() => {
              navigate('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
              currentPage === 'home' ? 'text-[var(--st-primary)] font-semibold bg-amber-500/10' : 'text-slate-600'
            }`}
          >
            <Home className="w-4 h-4 shrink-0" />
            <span className="truncate">Home</span>
          </button>
          <button
            type="button"
            onClick={() => {
              navigate('packages');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
              currentPage === 'packages' ? 'text-[var(--st-primary)] font-semibold bg-amber-500/10' : 'text-slate-600'
            }`}
          >
            <Compass className="w-4 h-4 shrink-0" />
            <span className="truncate">Packages</span>
          </button>
          <button
            type="button"
            onClick={() => openEnquiryFor('Custom Family India Tour')}
            className="flex-1 min-w-0 flex flex-col items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium text-slate-600 transition-colors"
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span className="truncate">Enquire</span>
          </button>
          <button
            type="button"
            onClick={onOpenBookingApp}
            className="flex-1 min-w-0 flex flex-col items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold text-[var(--st-secondary)] transition-colors"
          >
            <CalendarCheck className="w-4 h-4 text-[var(--st-primary)] shrink-0" />
            <span className="truncate">Book App</span>
          </button>
        </div>
      </nav>

      <MobileInstallBanner />

      <EnquiryModal
        open={enquiryModalOpen}
        initialPackageTitle={selectedPackageTitle}
        websiteConfig={websiteConfig}
        onClose={() => setEnquiryModalOpen(false)}
        onOpenBookingApp={onOpenBookingApp}
      />
    </div>
  );
};
