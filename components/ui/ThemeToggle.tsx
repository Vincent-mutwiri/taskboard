'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';

type ThemeToggleProps = {
  /** Use on dark hero backgrounds so icons are not body-colored (invisible on black). */
  className?: string;
};

export function ThemeToggle({ className }: ThemeToggleProps) {
  const [mounted, setMounted] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    setMounted(true);
  }, []);

  const baseBtn =
    'inline-flex items-center justify-center rounded-md p-2 transition-colors text-foreground hover:bg-black/10 dark:hover:bg-white/10';

  if (!mounted) {
    return (
      <button
        type="button"
        className={[baseBtn, className].filter(Boolean).join(' ')}
        aria-label="Toggle theme"
      >
        <Sun className="h-5 w-5 shrink-0 text-current" aria-hidden />
      </button>
    );
  }

  const isDark = resolvedTheme === 'dark';

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      className={[baseBtn, className].filter(Boolean).join(' ')}
      aria-label="Toggle theme"
    >
      {isDark ? (
        <Sun className="h-5 w-5 shrink-0 text-yellow-500" aria-hidden />
      ) : (
        <Moon className="h-5 w-5 shrink-0 text-current" aria-hidden />
      )}
    </button>
  );
}
