'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import Fab from '@mui/material/Fab';
import Tooltip from '@mui/material/Tooltip';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { AiCopilotDrawer } from './AiCopilotDrawer';

export function AiCopilotFab() {
  const [open, setOpen] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(null);
  const pathname = usePathname();

  const tripId = useMemo(() => {
    const match = pathname?.match(/^\/tripdetails\/([^/]+)/);
    return match ? match[1] : null;
  }, [pathname]);

  useEffect(() => {
    let active = true;
    fetch('/api/accounts')
      .then((r) => (r.ok ? r.json() : []))
      .then((accounts: Array<{ id: string }>) => {
        if (active && Array.isArray(accounts) && accounts.length > 0) {
          const saved =
            typeof window !== 'undefined'
              ? window.localStorage.getItem('shldr_active_account_id')
              : null;
          const match = accounts.find((a) => a.id === saved) ?? accounts[0];
          setAccountId(match.id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <Tooltip title="Ask Shldr AI Copilot">
        <Fab
          color="primary"
          aria-label="Open AI Travel Copilot"
          onClick={() => setOpen(true)}
          sx={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            zIndex: 1200,
          }}
        >
          <AutoAwesomeIcon />
        </Fab>
      </Tooltip>
      <AiCopilotDrawer
        open={open}
        onClose={() => setOpen(false)}
        accountId={accountId}
        tripId={tripId}
      />
    </>
  );
}
