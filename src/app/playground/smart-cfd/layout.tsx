import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo';
import { AppBreadcrumb } from '@/components/tools/AppBreadcrumb';

export const metadata: Metadata = buildMetadata({
  title: 'Smart CFD Insights (App)',
  description: 'Sign in to Smart CFD Insights, the private-beta AI analysis of your PushPress history.',
  path: '/tools/pushpress-insights',
  ogImage: '/tools/pushpress-insights/og',
});

export default function SmartCfdLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppBreadcrumb toolSlug="pushpress-insights" toolName="Smart CFD Insights" />
      {children}
    </>
  );
}
