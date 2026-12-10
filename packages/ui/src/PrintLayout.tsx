import React from 'react';
import { Printer } from 'lucide-react';
import { Button } from './primitives.js';

export interface PrintLayoutProps {
  companyName: string;
  documentTitle: string;
  documentNumber: string;
  documentDate: string;
  paperSize?: 'A4' | 'A5' | 'THERMAL';
  children: React.ReactNode;
}

/**
 * Reusable Enterprise Print / PDF Layout (Part 10).
 * Uses CSS @media print so browser Print / Save-as-PDF produces clean A4/A5/Thermal output.
 */
export function PrintLayout({
  companyName,
  documentTitle,
  documentNumber,
  documentDate,
  paperSize = 'A4',
  children,
}: PrintLayoutProps) {
  const widthClass =
    paperSize === 'THERMAL' ? 'max-w-[320px]' : paperSize === 'A5' ? 'max-w-[560px]' : 'max-w-[820px]';

  return (
    <div className="space-y-3">
      <div className="flex justify-end print:hidden">
        <Button size="sm" variant="secondary" onClick={() => window.print()}>
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Print / Save PDF ({paperSize})</span>
        </Button>
      </div>

      <article className={`mx-auto ${widthClass} rounded-[8px] border border-slate-200 bg-white p-6 print:border-0 print:p-0`}>
        <header className="flex items-start justify-between border-b border-slate-200 pb-4">
          <div>
            <div className="text-base font-bold text-[#1F4E9D]">{companyName}</div>
            <div className="text-xs text-slate-500">Official System-Generated Document</div>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold text-slate-900">{documentTitle}</div>
            <div className="font-mono text-xs text-slate-700">{documentNumber}</div>
            <div className="text-xs text-slate-500">{documentDate}</div>
          </div>
        </header>

        <div className="py-4">{children}</div>

        <footer className="mt-6 flex justify-between border-t border-slate-200 pt-4 text-xs text-slate-500">
          <span>Prepared By: System User</span>
          <span>Authorized Signatory</span>
        </footer>
      </article>
    </div>
  );
}
