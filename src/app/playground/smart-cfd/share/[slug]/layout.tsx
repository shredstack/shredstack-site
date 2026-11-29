import type { Metadata } from 'next';

// Shared dashboards contain another person's training data and name: never index them.
export const metadata: Metadata = {
  title: 'Smart CFD Insights — Shared Dashboard',
  description: 'AI-powered CrossFit workout analysis dashboard.',
  robots: { index: false, follow: false },
};

export default function SharedDashboardLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
