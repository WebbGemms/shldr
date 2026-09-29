'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import {
  Container,
} from '@mui/material';
import { motion, AnimatePresence } from 'motion/react';
import { useRouter, useSearchParams } from 'next/navigation';
import SubTabs from '../../components/SubTabs';
import TripCards from '../../components/TripCards';
import UncategorizedEventCards from '../../components/UncategorizedEventCards';
import { useTrips, filterTrips, formatTrip, type APITrip, type UITrip } from '../../hooks/use-trips';
import type { LocationDisplayMode } from '../../lib/location-image';

const TAB_INDEX: Record<string, number> = {
  upcoming: 0,
  active: 1,
  past: 2,
  uncategorized: 3,
};

function TripsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const paramTab = tabParam !== null && TAB_INDEX[tabParam] !== undefined ? TAB_INDEX[tabParam] : null;
  const [chosenTab, setChosenTab] = useState<number | null>(paramTab);
  const [prevTabParam, setPrevTabParam] = useState(tabParam);
  if (tabParam !== prevTabParam) {
    setPrevTabParam(tabParam);
    setChosenTab(paramTab);
  }
  const [accountId, setAccountId] = useState<string>('');
  const [displayMode, setDisplayMode] = useState<LocationDisplayMode>('map');
  const [typeFilter, setTypeFilter] = useState<'all' | 'personal' | 'work'>('all');
  const { trips, loading, error, setTrips } = useTrips(accountId);

  useEffect(() => {
    fetch('/api/accounts')
      .then((res) => (res.ok ? res.json() : []))
      .then((accounts) => {
        if (accounts.length > 0) {
          setAccountId(accounts[0].id);
          setDisplayMode(accounts[0].locationDisplayMode ?? 'map');
        }
      })
      .catch(() => {});
  }, []);

  const handleTripClick = (trip: UITrip) => {
    router.push(`/tripdetails/${trip.id}`);
  };

  const handleTripCreated = (trip: APITrip) => {
    setTrips((prev) => [...prev, formatTrip(trip)]);
  };

  const handleTripDeleted = (tripId: string) => {
    setTrips((prev) => prev.filter((t) => t.id !== tripId));
  };

  const handleTripUpdated = (updatedTrip: UITrip) => {
    setTrips((prev) => prev.map((t) => (t.id === updatedTrip.id ? updatedTrip : t)));
  };

  const tabValue = chosenTab ?? (filterTrips(trips, 1).length > 0 ? 1 : 0);
  const filteredTrips = useMemo(() => {
    const byDate = filterTrips(trips, tabValue);
    return typeFilter === 'all' ? byDate : byDate.filter((trip) => trip.type === typeFilter);
  }, [trips, tabValue, typeFilter]);
  const uncategorizedTrip = useMemo(
    () => trips.find((trip) => trip.isUncategorized && (typeFilter === 'all' || trip.type === typeFilter)) ?? null,
    [trips, typeFilter],
  );

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2, sm: 4 }, px: { xs: 2, sm: 3 } }}>
      <AnimatePresence mode="wait">
        <motion.div
          key="list"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
        >
          <SubTabs value={tabValue} onChange={(_, v) => setChosenTab(v)} accountId={accountId} onTripCreated={handleTripCreated} typeFilter={typeFilter} onTypeFilterChange={setTypeFilter} />

          {tabValue === 3 ? (
            <UncategorizedEventCards trip={uncategorizedTrip} tripsLoading={loading} />
          ) : (
            <TripCards loading={loading} error={error} trips={filteredTrips} onTripClick={handleTripClick} onTripDeleted={handleTripDeleted} onTripUpdated={handleTripUpdated} displayMode={displayMode} />
          )}
        </motion.div>
      </AnimatePresence>
    </Container>
  );
}

export default function TripsPage() {
  return (
    <Suspense fallback={null}>
      <TripsPageContent />
    </Suspense>
  );
}
