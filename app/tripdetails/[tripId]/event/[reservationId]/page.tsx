'use client';

import { useEffect } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';

export default function TripEventDetailPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();

  const tripId = params.tripId as string;
  const reservationId = params.reservationId as string;
  const mode = searchParams.get('mode') === 'edit' ? 'edit' : 'view';
  const from = searchParams.get('from');

  useEffect(() => {
    if (!tripId || !reservationId) return;
    const query = new URLSearchParams();
    query.set('event', reservationId);
    if (mode === 'edit') query.set('mode', 'edit');
    if (from) query.set('from', from);
    router.replace(`/tripdetails/${tripId}?${query.toString()}`);
  }, [tripId, reservationId, mode, from, router]);

  return null;
}
