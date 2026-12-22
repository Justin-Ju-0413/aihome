'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutGrid,
  Network,
  Bot,
  Store,
  BarChart3,
  FlaskConical,
  Terminal,
  Package,
  KeyRound,
  RefreshCw,
  Settings,
  HeartPulse,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';

type NavItem = { href: string; labelKey: DictKey; testId: string; icon: typeof LayoutGrid };

const navGroups: Array<{ zh: string; en: string; items: NavItem[] }> = [
  {
    zh: '工作区',
    en: 'Workspace',
    items: [
      { href: '/board', labelKey: 'nav.board', testId: 'nav-board', icon: LayoutGrid },
      { href: '/graph', labelKey: 'nav.graph', testId: 'nav-graph', icon: Network },
      { href: '/agents', labelKey: 'nav.agents', testId: 'nav-agents', icon: Bot },
    ],
  },
  {
    zh: '工坊',
    en: 'Studio',
    items: [
      { href: '/marketplace', labelKey: 'nav.marketplace', testId: 'nav-marketplace', icon: Store },
      { href: '/workbench', labelKey: 'nav.workbench', testId: 'nav-workbench', icon: FlaskConical },
      { href: '/console', labelKey: 'nav.console', testId: 'nav-console', icon: Terminal },
    ],
  },
  {
    zh: '数据',
    en: 'Data',
    items: [
      { href: '/usage', labelKey: 'nav.usage', testId: 'nav-usage', icon: BarChart3 },
      { href: '/skills', labelKey: 'nav.registry', testId: 'nav-skills', icon: Package },
    ],
  },
  {
    zh: '系统',
    en: 'System',
    items: [
      { href: '/vault', labelKey: 'nav.vault', testId: 'nav-vault', icon: KeyRound },
      { href: '/sync', labelKey: 'nav.sync', testId: 'nav-sync', icon: RefreshCw },
      { href: '/settings', labelKey: 'nav.settings', testId: 'nav-settings', icon: Settings },
    ],
  },
];

export function TopNav() {
  const pathname = usePathname();
  const { t, lang, setLang } = useI18n();

  if (pathname === '/onboarding' || pathname === '/widget') return null;

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/');

  return (
    <nav className="flex shrink-0 items-center gap-3 overflow-x-auto border-b border-divider bg-card px-4 py-2 md:h-screen md:w-56 md:flex-col md:items-stretch md:gap-0 md:overflow-visible md:border-b-0 md:border-r md:px-3 md:py-5">
      {/* 品牌 */}
      <Link href="/" className="flex shrink-0 items-center gap-2 pr-2 md:px-2">
        <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-[5px] bg-accent">
          <span className="h-2 w-2 rounded-[1px] bg-white" />
        </span>
        <span className="font-heading text-lg font-bold tracking-tight text-heading">AIHome</span>
      </Link>

      {/* 分组导航 */}
      <div className="flex items-center gap-0.5 md:mt-6 md:flex-1 md:flex-col md:items-stretch md:gap-0">
        {navGroups.map((group) => (
          <div key={group.en} className="flex items-center gap-0.5 md:mb-4 md:block">
            <div className="kicker hidden px-2 pb-1.5 md:block">{lang === 'zh' ? group.zh : group.en}</div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  data-testid={item.testId}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'nav-link',
                    active ? 'nav-link-active text-primary' : 'text-secondary hover:text-primary'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{t(item.labelKey)}</span>
                </Link>
              );
            })}
          </div>
        ))}

        {/* 健康检查 */}
        <div className="md:mt-auto md:mb-3">
          <Link
            href="/health"
            data-testid="nav-health"
            aria-current={isActive('/health') ? 'page' : undefined}
            className={cn(
              'nav-link',
              isActive('/health') ? 'nav-link-active text-primary' : 'text-secondary hover:text-primary'
            )}
          >
            <HeartPulse className="h-4 w-4 shrink-0" />
            <span>{t('health.title')}</span>
          </Link>
        </div>
      </div>

      {/* 语言切换 */}
      <div
        className="flex shrink-0 items-center gap-1 rounded-[6px] border border-card-border px-1.5 py-1 text-xs md:mt-2 md:self-stretch md:justify-center"
        data-testid="lang-switch"
      >
        <button
          onClick={() => setLang('zh')}
          className={cn(
            'rounded px-1.5 py-0.5 transition-colors',
            lang === 'zh' ? 'bg-primary/10 font-semibold text-primary' : 'text-muted hover:text-primary'
          )}
        >
          中
        </button>
        <span className="text-divider">/</span>
        <button
          onClick={() => setLang('en')}
          className={cn(
            'rounded px-1.5 py-0.5 transition-colors',
            lang === 'en' ? 'bg-primary/10 font-semibold text-primary' : 'text-muted hover:text-primary'
          )}
        >
          EN
        </button>
      </div>
    </nav>
  );
}
