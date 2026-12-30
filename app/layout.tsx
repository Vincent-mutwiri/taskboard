import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Playfair_Display, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { initializeEnvironment, initializeIndexes } from "@/lib/db/init";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { ToastProvider } from '@/components/providers/ToastProvider';
import { PwaShell } from "@/components/pwa/PwaShell";
import { getPlatformSettings } from '@/lib/services/platform-settings.service';

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPlatformSettings();

  return {
    title: settings.name,
    description: "Project and task collaboration",
    applicationName: settings.name,
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: settings.name,
    },
    formatDetection: {
      telephone: false,
    },
    icons: {
      icon: [
        { url: "/logo.svg?v=3", type: "image/svg+xml" },
        { url: "/icons/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512.png?v=3", sizes: "512x512", type: "image/png" },
        { url: "/favicon.ico", sizes: "any" },
        { url: settings.faviconUrl },
      ],
      shortcut: settings.faviconUrl || "/logo.svg?v=3",
      apple: [
        { url: "/icons/apple-touch-icon.png?v=3", sizes: "180x180", type: "image/png" },
        { url: "/icons/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
      ],
    },
    other: {
      "mobile-web-app-capable": "yes",
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0A0B0D" },
    { media: "(prefers-color-scheme: dark)", color: "#0A0B0D" },
  ],
};

// Validate environment variables and initialize database indexes on app startup.
// Index init is best-effort: a network failure (e.g. Atlas unreachable) must not
// crash the server process or block the homepage from rendering.
try {
  initializeEnvironment();
} catch (error) {
  console.error('Environment validation failed:', error);
  if (process.env.NODE_ENV === 'production') throw error;
}

initializeIndexes().catch((error) => {
  const msg = error instanceof Error ? error.message : String(error);
  console.warn(
    `[DB] Index initialization failed — the app will still start but DB operations may fail.\n  Reason: ${msg}`
  );
});

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const settings = await getPlatformSettings();

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${playfair.variable} ${inter.variable} ${jetbrains.variable} dark h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Material Symbols — used by glass shell nav icons */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=block"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
        >
          <ToastProvider>
            {children}
            <PwaShell appName={settings.name} />
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
