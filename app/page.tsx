import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import { WovenLightHero } from '@/components/ui/woven-light-hero';

export default async function Home() {
  const session = await getSession();

  if (session.isAuthenticated) {
    redirect('/dashboard');
  }

  return <WovenLightHero />;
}
