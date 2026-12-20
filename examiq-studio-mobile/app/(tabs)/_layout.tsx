import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/hooks/useTheme';
import { serverClient } from '@/services/api/serverClient';

function TabIconWithIndicator({
  focused,
  name,
  color,
  primaryColor,
}: {
  focused: boolean;
  name: keyof typeof Ionicons.glyphMap;
  color: any;
  primaryColor: string;
}) {
  return (
    <View style={styles.iconWrap}>
      {focused ? <View style={[styles.topBar, { backgroundColor: primaryColor }]} /> : null}
      <Ionicons name={name} size={23} color={color} />
    </View>
  );
}

export default function TabLayout() {
  const { colors, tokens } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 10);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    serverClient.getAuthSession().then((s) => {
      setIsAdmin(s?.user?.role === 'admin');
    });
  }, []);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 0,
          borderTopLeftRadius: 22,
          borderTopRightRadius: 22,
          height: 58 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 4,
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          ...tokens.shadows.tabBar,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontFamily: tokens.fonts.semiBold,
        },
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused, color }) => (
            <TabIconWithIndicator
              focused={focused}
              name={focused ? 'home' : 'home-outline'}
              color={color}
              primaryColor={colors.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="dashboard"
        options={{ href: null }}
      />
      <Tabs.Screen
        name="builder"
        options={{
          title: 'Create',
          tabBarIcon: ({ focused, color }) => (
            <TabIconWithIndicator
              focused={focused}
              name={focused ? 'add-circle' : 'add-circle-outline'}
              color={color}
              primaryColor={colors.primary}
            />
          ),
        }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            router.push('/create-mode');
          },
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'History',
          tabBarIcon: ({ focused, color }) => (
            <TabIconWithIndicator
              focused={focused}
              name={focused ? 'time' : 'time-outline'}
              color={color}
              primaryColor={colors.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ focused, color }) => (
            <TabIconWithIndicator
              focused={focused}
              name={focused ? 'settings' : 'settings-outline'}
              color={color}
              primaryColor={colors.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="admin"
        options={
          isAdmin
            ? {
                title: 'Admin',
                tabBarIcon: ({ focused, color }) => (
                  <TabIconWithIndicator
                    focused={focused}
                    name={focused ? 'shield' : 'shield-outline'}
                    color={color}
                    primaryColor={colors.primary}
                  />
                ),
              }
            : { href: null }
        }
      />
      {/* Hidden tabs - accessible via router.push but not in tab bar */}
      <Tabs.Screen name="plans" options={{ href: null }} />
      <Tabs.Screen name="profile" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
    width: 48,
  },
  topBar: {
    position: 'absolute',
    top: -4,
    width: 26,
    height: 3,
    borderRadius: 99,
  },
});
