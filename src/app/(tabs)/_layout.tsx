import { Tabs } from 'expo-router';
import { Dumbbell, Footprints, Scale, Utensils } from 'lucide-react-native';

import { useTheme } from '@/hooks/use-theme';

// A rota Corpo é a inicial das tabs. O redirect de src/app/index.tsx também leva para /body com sessão.
export const unstable_settings = {
  anchor: 'body',
};

export default function TabsLayout() {
  const colors = useTheme();

  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.backgroundSelected },
      }}>
      <Tabs.Screen
        name="workout"
        options={{
          title: 'Treino',
          tabBarIcon: ({ color, size }) => <Dumbbell color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="running"
        options={{
          title: 'Corrida',
          tabBarIcon: ({ color, size }) => <Footprints color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="nutrition"
        options={{
          title: 'Comida',
          tabBarIcon: ({ color, size }) => <Utensils color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="body"
        options={{
          title: 'Corpo',
          tabBarIcon: ({ color, size }) => <Scale color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
