import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StyleSheet } from 'react-native';

import { modules } from '@/modules/registry';
import { SyncProvider } from '@/core/sync/SyncProvider';
import { useAppTheme } from '@/core/theme/ThemeProvider';

export default function AppTabsLayout() {
  const { colors } = useAppTheme();
  const tabModules = modules.flatMap((module) => (module.tab ? [module] : []));

  return (
    <SyncProvider>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.textSecondary,
          tabBarHideOnKeyboard: true,
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
          tabBarStyle: {
            backgroundColor: colors.tabBar,
            borderTopColor: colors.border,
            borderTopWidth: StyleSheet.hairlineWidth,
          },
        }}>
        {tabModules.map((module) => {
          const tab = module.tab!;
          return (
            <Tabs.Screen
              key={module.id}
              name={tab.screenName}
              options={{
                title: tab.title,
                tabBarIcon: ({ color, focused, size }) => (
                  <Ionicons
                    name={focused ? tab.iconActive : tab.icon}
                    color={color as string}
                    size={size}
                  />
                ),
              }}
            />
          );
        })}
        <Tabs.Screen
          name="settings"
          options={{
            title: '我的',
            tabBarIcon: ({ color, focused, size }) => (
              <Ionicons
                name={focused ? 'person-circle' : 'person-circle-outline'}
                color={color as string}
                size={size}
              />
            ),
          }}
        />
      </Tabs>
    </SyncProvider>
  );
}
