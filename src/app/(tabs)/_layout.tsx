import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Tabs } from 'expo-router';
import { LABELS } from '@/lib/labels';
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
        options={{ title: LABELS.homeTab, tabBarIcon: ({ color, size }) => <Ionicons name="add-circle-outline" size={size} color={String(color)} /> }}
      />
      <Tabs.Screen
        name="mylog"
        options={{ title: LABELS.myTab, tabBarIcon: ({ color, size }) => <Ionicons name="book-outline" size={size} color={String(color)} /> }}
      />
      <Tabs.Screen
        name="feed"
        options={{ title: LABELS.feedTab, tabBarIcon: ({ color, size }) => <Ionicons name="newspaper-outline" size={size} color={String(color)} /> }}
      />
      <Tabs.Screen
        name="friends"
        options={{
          title: LABELS.friendsTab,
          tabBarIcon: ({ color, size }) => <Ionicons name="people-outline" size={size} color={String(color)} />,
          tabBarBadge: requests || undefined,
          tabBarBadgeStyle: { backgroundColor: c.red, color: '#fff' },
        }}
      />
    </Tabs>
  );
}
