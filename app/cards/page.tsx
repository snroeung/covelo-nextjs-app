import type { Metadata } from 'next';
import { CardsPage } from '@/components/cards/CardsPage';
import { Footer } from '@/components/layout/Footer';
import { NavBar } from '@/components/layout/NavBar';

export const metadata: Metadata = {
  title: 'Cards | covelo',
  description: 'The biggest features of each travel card, with the offers live for it right now.',
};

export default function Page() {
  return (
    <div className="flex min-h-screen flex-col bg-gph-bg">
      <NavBar />
      <main className="flex-1">
        <CardsPage />
      </main>
      <Footer />
    </div>
  );
}
