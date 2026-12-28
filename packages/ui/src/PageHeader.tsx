import React from 'react';
import { ChevronRight } from 'lucide-react';

export interface PageHeaderProps {
  breadcrumbs?: string[];
  title: string;
  description?: string;
  actions?: React.ReactNode;
}

export function PageHeader({ breadcrumbs, title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-2">
      <div>
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#73827C]">
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={crumb}>
                {idx > 0 && <ChevronRight className="h-3 w-3 text-[#B8652B]" aria-hidden="true" />}
                <span
                  className={
                    idx === breadcrumbs.length - 1
                      ? 'rounded-full bg-[#FDF4EC] px-2.5 py-0.5 text-[#9A4D1A] ring-1 ring-[#B8652B]/25'
                      : 'hover:text-[#14241E]'
                  }
                >
                  {crumb}
                </span>
              </React.Fragment>
            ))}
          </nav>
        )}
        <h1 className="text-2xl font-bold tracking-tight text-[#14241E]">{title}</h1>
        {description && <p className="mt-1 text-sm text-[#465952]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
