import { Tabs } from 'expo-router/js-tabs';

import { AppTabBar } from '@/components/AppTabBar';
import { auth } from '@/lib/firebase';

/** Chat (opens first) · Overview · Activity · Insights · Profile. */
export default function TabsLayout() {
  if (!auth.currentUser) return null; // the auth gate swaps this out right after sign-out

  return (
    <Tabs tabBar={(props) => <AppTabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="overview" />
      <Tabs.Screen name="activity" />
      <Tabs.Screen name="insights" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
