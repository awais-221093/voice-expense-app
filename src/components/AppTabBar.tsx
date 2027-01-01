import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import { TAB_BAR_HEIGHT, radius, useTheme } from '@/theme';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Route name → label and icons (filled when active). Order in the bar follows the routes. */
const TABS: Record<string, { label: string; icon: IconName; activeIcon: IconName }> = {
  index: { label: 'Chat', icon: 'message-text-outline', activeIcon: 'message-text' },
  overview: { label: 'Overview', icon: 'home-variant-outline', activeIcon: 'home-variant' },
  activity: { label: 'Activity', icon: 'receipt-text-outline', activeIcon: 'receipt-text' },
  insights: { label: 'Insights', icon: 'chart-donut', activeIcon: 'chart-donut' },
  profile: { label: 'Profile', icon: 'account-circle-outline', activeIcon: 'account-circle' },
};

/** Five plain tabs. Recording lives in the Chat tab's input bar. */
export function AppTabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const c = useTheme();

  const renderTab = (index: number) => {
    const route = state.routes[index];
    const meta = TABS[route.name] ?? { label: route.name, icon: 'circle', activeIcon: 'circle' };
    const focused = index === state.index;
    const onPress = () => {
      const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) {
        haptics.tick();
        navigateToTab(route.key);
      }
    };
    return (
      <Pressable
        key={route.key}
        onPress={onPress}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={meta.label}
        style={styles.tab}>
        <View style={[styles.pill, focused && { backgroundColor: c.surfaceAlt }]}>
          <MaterialCommunityIcons
            name={focused ? meta.activeIcon : meta.icon}
            size={24}
            color={focused ? c.primary : c.textMuted}
          />
        </View>
        <AppText
          variant="small"
          color={focused ? c.text : c.textMuted}
          style={styles.label}
          // The bar has a fixed height; beyond 1.3× the labels clip.
          maxFontSizeMultiplier={1.3}
          numberOfLines={1}>
          {meta.label}
        </AppText>
      </Pressable>
    );
  };

  return (
    <View
      style={[
        styles.bar,
        {
          height: TAB_BAR_HEIGHT + insets.bottom,
          paddingBottom: insets.bottom,
          backgroundColor: c.surface,
          borderTopColor: c.border,
        },
      ]}
      accessibilityRole="tablist">
      {state.routes.map((_, i) => renderTab(i))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, height: TAB_BAR_HEIGHT },
  pill: {
    width: 56,
    height: 30,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 12 },
});
