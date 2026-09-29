'use client';

import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Divider,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { DeleteIcon } from '@/components/Icons';

type TripType = 'personal' | 'work';
type ReservationEmail = { id: string; email: string; tripType: TripType };

export default function ReservationEmails({ accountId, primaryEmail }: { accountId: string; primaryEmail: string }) {
  const [rows, setRows] = useState<ReservationEmail[]>([]);
  const [email, setEmail] = useState('');
  const [tripType, setTripType] = useState<TripType>('personal');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endpoint = `/api/accounts/${accountId}/reservation-emails`;

  useEffect(() => {
    fetch(endpoint)
      .then(async (response) => {
        if (!response.ok) throw new Error('Could not load reservation emails');
        setRows(await response.json());
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [endpoint]);

  const addEmail = async () => {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, tripType }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not add email');
      setRows((current) => [...current, data].sort((a, b) => a.email.localeCompare(b.email)));
      setEmail('');
      setTripType('personal');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add email');
    } finally {
      setSaving(false);
    }
  };

  const updateType = async (row: ReservationEmail, nextType: TripType) => {
    setError(null);
    const response = await fetch(`${endpoint}/${row.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tripType: nextType }),
    });
    if (!response.ok) {
      setError('Could not update email');
      return;
    }
    setRows((current) => current.map((item) => item.id === row.id ? { ...item, tripType: nextType } : item));
  };

  const removeEmail = async (row: ReservationEmail) => {
    setError(null);
    const response = await fetch(`${endpoint}/${row.id}`, { method: 'DELETE' });
    if (!response.ok) {
      setError('Could not remove email');
      return;
    }
    setRows((current) => current.filter((item) => item.id !== row.id));
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="h6" fontWeight={700}>Reservation emails</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Accept forwarded reservations from additional email addresses and choose how trips from each address are classified.
        </Typography>
        <Divider sx={{ my: 2 }} />
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Stack spacing={1.5}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
            <Typography sx={{ flex: 1 }}>{primaryEmail}</Typography>
            <TextField select size="small" value="personal" disabled sx={{ width: 130 }}>
              <MenuItem value="personal">Personal</MenuItem>
            </TextField>
          </Stack>
          {loading ? <CircularProgress size={24} /> : rows.map((row) => (
            <Stack key={row.id} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
              <Typography sx={{ flex: 1, wordBreak: 'break-all' }}>{row.email}</Typography>
              <TextField
                select
                size="small"
                value={row.tripType}
                onChange={(event) => void updateType(row, event.target.value as TripType)}
                sx={{ width: 130 }}
              >
                <MenuItem value="personal">Personal</MenuItem>
                <MenuItem value="work">Work</MenuItem>
              </TextField>
              <IconButton aria-label={`Remove ${row.email}`} onClick={() => void removeEmail(row)}>
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Stack>
          ))}
        </Stack>
        <Box sx={{ mt: 2.5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <TextField
              size="small"
              type="email"
              label="Additional email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              sx={{ flex: 1 }}
            />
            <TextField select size="small" label="Trip type" value={tripType} onChange={(event) => setTripType(event.target.value as TripType)} sx={{ width: { sm: 140 } }}>
              <MenuItem value="personal">Personal</MenuItem>
              <MenuItem value="work">Work</MenuItem>
            </TextField>
            <Button variant="contained" disabled={saving || !email.trim()} onClick={() => void addEmail()}>
              {saving ? 'Adding…' : 'Add email'}
            </Button>
          </Stack>
        </Box>
      </CardContent>
    </Card>
  );
}
