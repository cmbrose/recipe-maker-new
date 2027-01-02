'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession, signIn, signOut } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { BookOpen, House, LogIn, LogOut, NotebookTabs, Tag, User } from 'lucide-react';

const navItems = [
  { href: '/', label: 'Home', icon: House },
  { href: '/recipes', label: 'Recipes', icon: BookOpen },
  { href: '/menus', label: 'Menus', icon: NotebookTabs },
  { href: '/tags', label: 'Tags', icon: Tag },
];

export function MainNav() {
  const pathname = usePathname();
  const { data: session, status } = useSession();

  return (
    <header className="border-b bg-background">
      <div className="container mx-auto flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-8">
          <Link href="/" className="truncate text-lg font-semibold tracking-tight sm:text-xl">
            Recipe Maker
          </Link>
          <nav aria-label="Primary navigation" className="hidden items-center gap-1 sm:flex">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={(item.href === '/' ? pathname === '/' : pathname === item.href || pathname.startsWith(`${item.href}/`)) ? 'page' : undefined}
                className={cn(
                  'rounded-full px-4 py-3 text-sm font-medium transition-colors hover:bg-secondary',
                  (item.href === '/' ? pathname === '/' : pathname === item.href || pathname.startsWith(`${item.href}/`))
                    ? 'bg-secondary text-secondary-foreground'
                    : 'text-muted-foreground'
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {status === 'loading' ? (
            <div className="text-sm text-muted-foreground">Loading...</div>
          ) : session ? (
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 text-sm lg:flex">
                <User className="h-4 w-4" />
                <span>{session.user?.name || session.user?.email}</span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => signOut()}
              >
                <LogOut className="h-4 w-4 mr-2" />
                Sign Out
              </Button>
            </div>
          ) : (
            <Button
              variant="default"
              size="sm"
              onClick={() => signIn('google')}
            >
              <LogIn className="h-4 w-4 mr-2" />
              Sign In
            </Button>
          )}
        </div>
      </div>
      <nav aria-label="Primary navigation" className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_12px_rgba(25,29,24,0.06)] backdrop-blur sm:hidden">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link key={href} href={href} aria-current={active ? 'page' : undefined} className="flex min-h-16 flex-1 flex-col items-center justify-center gap-1 py-2 text-xs font-medium text-muted-foreground">
              <span className={cn('flex h-8 w-16 items-center justify-center rounded-full', active && 'bg-secondary text-secondary-foreground')}>
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className={active ? 'text-foreground' : undefined}>{label}</span>
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
