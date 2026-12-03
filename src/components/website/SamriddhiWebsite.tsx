import React, { useEffect, useState } from 'react';
import { AboutPage } from './AboutPage';
import { ContactPage } from './ContactPage';
import { EnquiryModal } from './EnquiryModal';
import { HomePage } from './HomePage';
import { PackagesPage } from './PackagesPage';
import { WebsiteFooter } from './WebsiteFooter';
import { WebsiteHeader, type PublicPage } from './WebsiteHeader';

interface SamriddhiWebsiteProps {
  onOpenBookingApp: () => void;
}

function pageFromPath(pathname: string): PublicPage {
  if (pathname.startsWith('/packages')) return 'packages';
  if (pathname.startsWith('/about')) return 'about';
  if (pathname.startsWith('/contact')) return 'contact';
  return 'home';
}

function pathForPage(page: PublicPage): string {
  if (page === 'home') return '/';
  return `/${page}`;
}

export const SamriddhiWebsite: React.FC<SamriddhiWebsiteProps> = ({
  onOpenBookingApp,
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
    <div className="min-h-screen flex flex-col bg-[#FFFBF5] text-slate-900">
      <WebsiteHeader
        currentPage={currentPage}
        onNavigate={navigate}
        onBookNow={onOpenBookingApp}
        onPlanTrip={() => openEnquiryFor('Custom Family India Tour')}
      />

      <main className="flex-1">
        {currentPage === 'home' && (
          <HomePage
            onNavigate={navigate}
            onEnquirePackage={openEnquiryFor}
          />
        )}
        {currentPage === 'packages' && (
          <PackagesPage onEnquirePackage={openEnquiryFor} />
        )}
        {currentPage === 'about' && (
          <AboutPage
            onEnquire={openEnquiryFor}
            onBookNow={onOpenBookingApp}
          />
        )}
        {currentPage === 'contact' && (
          <ContactPage onBookNow={onOpenBookingApp} />
        )}
      </main>

      <WebsiteFooter
        onNavigate={navigate}
        onBookNow={onOpenBookingApp}
        onSelectDestination={(dest) => {
          navigate('packages');
          openEnquiryFor(dest);
        }}
      />

      <EnquiryModal
        open={enquiryModalOpen}
        initialPackageTitle={selectedPackageTitle}
        onClose={() => setEnquiryModalOpen(false)}
        onOpenBookingApp={onOpenBookingApp}
      />
    </div>
  );
};
