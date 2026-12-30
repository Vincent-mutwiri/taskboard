'use client';

import { InstallPrompt, PwaRegister } from '@/components/pwa/PwaRegister';

/** Client island so the root layout can stay a server component. */
export function PwaShell({ appName }: { appName: string }) {
  return (
    <>
      <PwaRegister />
      <InstallPrompt appName={appName} />
    </>
  );
}
