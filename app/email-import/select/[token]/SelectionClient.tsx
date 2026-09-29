'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, CardContent, CircularProgress, Container, Stack, Typography } from '@mui/material';

type AccountChoice = { id: string; name: string };

export default function SelectionClient({ token, initialAccountId }: { token: string; initialAccountId?: string }) {
  const [accounts, setAccounts] = useState<AccountChoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const endpoint = `/api/email-import/select/${token}`;

  useEffect(() => {
    fetch(endpoint)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load account choices');
        setAccounts(data.accounts);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [endpoint]);

  const choose = useCallback(async (accountId: string) => {
    setSubmitting(accountId);
    setError(null);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not import reservation');
      setComplete(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import reservation');
    } finally {
      setSubmitting(null);
    }
  }, [endpoint]);

  useEffect(() => {
    if (!loading && !complete && !submitting && initialAccountId && accounts.some((account) => account.id === initialAccountId)) void choose(initialAccountId);
  }, [accounts, choose, complete, initialAccountId, loading, submitting]);

  return (
    <Container maxWidth="sm" sx={{ py: 8 }}>
      <Card>
        <CardContent sx={{ p: 4 }}>
          <Typography variant="h5" fontWeight={700}>Choose an account</Typography>
          <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>Select where this reservation should be imported.</Typography>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {complete ? <Alert severity="success">Your reservation was imported successfully. You can close this page.</Alert> : loading ? <CircularProgress /> : (
            <Stack spacing={1.5}>
              {accounts.map((account) => (
                <Button key={account.id} variant="outlined" disabled={Boolean(submitting)} onClick={() => void choose(account.id)}>
                  {submitting === account.id ? 'Importing…' : account.name}
                </Button>
              ))}
            </Stack>
          )}
        </CardContent>
      </Card>
    </Container>
  );
}
