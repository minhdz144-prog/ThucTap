import type { LucideIcon } from 'lucide-react';

export interface NavItem {
  label: string;
  shortLabel: string;
  tabLabel?: string;
  href: string;
  icon: LucideIcon;
}

export interface NavGroup {
  id: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  items: NavItem[];
}
