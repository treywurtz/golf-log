import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Tabs } from 'expo-router';
import { useStore } from '@/lib/store';
import { fonts, useColors } from '@/lib/theme';

export default function TabLayout() {
  const c = useColors();
  const { session, friends } = useStore();
  if (!session) return <Redirect href="/sign-in" />;
  const requests = friends.filter((f) => f.status === 'pending' && f.incoming).length;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.green,
        tabBarInactiveTintColor: c.soft,
        tabBarStyle: { backgroundColor: c.page, borderTopColor: c.rule },
        tabBarLabelStyle: { fontFamily: fonts.bodyBold, fontSize: 12 },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'My Rounds', tabBarIcon: ({ color, size }) => <Ionicons name="flag-outline" size={size} color={String(color)} /> }}
      />
      <Tabs.Screen
        name="feed"
        options={{ title: 'Friends’ Rounds', tabBarIcon: ({ color, size }) => <Ionicons name="newspaper-outline" size={size} color={String(color)} /> }}
      />
      <Tabs.Screen
        name="friends"
        options={{
          title: 'Friends',
          tabBarIcon: ({ color, size }) => <Ionicons name="people-outline" size={size} color={String(color)} />,
          tabBarBadge: requests || undefined,
          tabBarBadgeStyle: { backgroundColor: c.red, color: '#fff' },
        }}
      />
    </Tabs>
  );
}
