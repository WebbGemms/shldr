import { useMemo, useState } from 'react';
import { LayoutAnimation, View, StyleSheet } from 'react-native';
import { RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, FAB, SegmentedButtons, Text, useTheme } from 'react-native-paper';
import { filterTrips, type TripTab } from '@shldr/shared';
import { useAccounts } from '@/hooks/use-accounts';
import { useTrips } from '@/hooks/use-trips';
import { TripCard } from '@/components/TripCard';
import { NewTripSheet } from '@/components/NewTripSheet';
import { UncategorizedEventCards } from '@/components/UncategorizedEventCards';

const TABS: { value: TripTab; label: string }[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'active', label: 'Active' },
  { value: 'past', label: 'Past' },
  { value: 'uncategorized', label: 'Uncategorized' },
];

function isTripTab(value: unknown): value is TripTab {
  return typeof value === 'string' && TABS.some((t) => t.value === value);
}

export default function TripsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const paramTab = isTripTab(tabParam) ? tabParam : null;
  const [chosenTab, setChosenTab] = useState<TripTab | null>(paramTab);
  const [prevTabParam, setPrevTabParam] = useState(tabParam);
  if (tabParam !== prevTabParam) {
    setPrevTabParam(tabParam);
    setChosenTab(paramTab);
  }
  const [newTripOpen, setNewTripOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | 'personal' | 'work'>('all');

  const { data: accounts } = useAccounts();
  const accountId = accounts?.[0]?.id;
  const { data: trips, isLoading, isRefetching, refetch } = useTrips(accountId);

  const tab = chosenTab ?? (filterTrips(trips ?? [], 'active').length > 0 ? 'active' : 'upcoming');
  const visibleTrips = useMemo(() => {
    const byDate = filterTrips(trips ?? [], tab);
    return typeFilter === 'all' ? byDate : byDate.filter((trip) => trip.type === typeFilter);
  }, [trips, tab, typeFilter]);
  const uncategorizedTrip = useMemo(
    () => (trips ?? []).find((trip) => trip.isUncategorized && (typeFilter === 'all' || trip.type === typeFilter)) ?? null,
    [trips, typeFilter],
  );

  const openEvent = (tripId: string, reservationId: string) => {
    router.push(`/trips/${tripId}?reservationId=${reservationId}`);
  };

  return (
    <View style={[styles.flex, { backgroundColor: theme.colors.background }]}>
      <View style={styles.tabs}>
        <SegmentedButtons
          value={tab}
          onValueChange={(value) => {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setChosenTab(value as TripTab);
          }}
          buttons={TABS}
        />
        <SegmentedButtons
          value={typeFilter}
          onValueChange={(value) => setTypeFilter(value as 'all' | 'personal' | 'work')}
          buttons={[
            { value: 'all', label: 'All' },
            { value: 'personal', label: 'Personal' },
            { value: 'work', label: 'Work' },
          ]}
          style={styles.typeFilter}
        />
      </View>

      <View style={styles.content}>
        {tab === 'uncategorized' ? (
          <UncategorizedEventCards
            trip={uncategorizedTrip}
            tripsLoading={isLoading}
            accountId={accountId}
            onOpenEvent={openEvent}
          />
        ) : isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator />
          </View>
        ) : visibleTrips.length === 0 ? (
          <View style={styles.center}>
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              No {tab} trips yet.
            </Text>
          </View>
        ) : (
          <FlashList
            data={visibleTrips}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
            renderItem={({ item }) => (
              <TripCard trip={item} onPress={() => router.push(`/trips/${item.id}`)} />
            )}
          />
        )}
      </View>

      <FAB
        icon="plus"
        style={[
          styles.fab,
          {
            bottom: 88 + insets.bottom,
            backgroundColor: theme.colors.primary,
          },
        ]}
        color={theme.colors.onPrimary}
        onPress={() => setNewTripOpen(true)}
        disabled={!accountId}
      />
      {newTripOpen ? (
        <NewTripSheet
          visible
          onDismiss={() => setNewTripOpen(false)}
          onCreated={(tripId) => {
            setNewTripOpen(false);
            router.push(`/trips/${tripId}`);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flex: 1 },
  tabs: { paddingHorizontal: 16, paddingVertical: 12 },
  typeFilter: { marginTop: 8 },
  list: { paddingHorizontal: 16, paddingBottom: 176 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  fab: { position: 'absolute', right: 20 },
});
