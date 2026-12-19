import type { Metadata } from 'next';
import { SponsorRateCard } from '@/src/components/SponsorRateCard';

export const metadata: Metadata = {
  title: 'Sponsor Rate Card',
  description: 'Explore proposed Lityfied TV and Lit Gnosis sponsorship packages for original animation and audio drama. Inquiries only.',
  alternates: { canonical: 'https://lityfied.com/sponsors' },
};

export default function SponsorsPage() {
  return <SponsorRateCard />;
}
