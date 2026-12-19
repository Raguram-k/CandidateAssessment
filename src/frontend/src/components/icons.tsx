// Line icons for the staff navigation. Drawn here (24px grid, 1.8px stroke) so no icon library or CDN is needed.
import type { ReactNode } from 'react';

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export const DashboardIcon = () => (
  <Icon>
    <rect x="3" y="3" width="7.5" height="9" rx="1.5" />
    <rect x="13.5" y="3" width="7.5" height="5" rx="1.5" />
    <rect x="13.5" y="11" width="7.5" height="10" rx="1.5" />
    <rect x="3" y="15" width="7.5" height="6" rx="1.5" />
  </Icon>
);

export const CandidatesIcon = () => (
  <Icon>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
    <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.1.7 3.5 2.8 3.5 5.7" />
  </Icon>
);

export const ResultsIcon = () => (
  <Icon>
    <path d="M3 3v18h18" />
    <path d="M7.5 16v-4M12 16V8M16.5 16v-6" />
  </Icon>
);

export const QuestionBankIcon = () => (
  <Icon>
    <path d="M4.5 19V5a2 2 0 0 1 2-2H19.5v14H6.5a2 2 0 0 0-2 2 2 2 0 0 0 2 2h13v-4" />
    <path d="M10 7.7a2.2 2.2 0 1 1 3 2c-.6.3-1 .8-1 1.5v.3M12 14.1v.1" />
  </Icon>
);

export const StaffAccountsIcon = () => (
  <Icon>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c0-3.6 2.9-6 6.5-6 1.2 0 2.3.3 3.2.7" />
    <circle cx="18" cy="17" r="2.2" />
    <path d="M18 12.8v1.6M18 19.6v1.6M21.6 14.9l-1.4.8M15.8 18.3l-1.4.8M21.6 19.1l-1.4-.8M15.8 15.7l-1.4-.8" />
  </Icon>
);

export const AuditLogIcon = () => (
  <Icon>
    <path d="M12 2.5 4 5.5v6c0 4.8 3.4 8.6 8 10 4.6-1.4 8-5.2 8-10v-6z" />
    <path d="M8.5 12l2.4 2.4 4.6-4.8" />
  </Icon>
);
