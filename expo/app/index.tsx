import { Inter_400Regular, Inter_600SemiBold } from "@expo-google-fonts/inter";
import { Rajdhani_700Bold } from "@expo-google-fonts/rajdhani";
import { useFonts } from "expo-font";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { useThemeColors } from "@/lib/theme";

// The website's service categories. These are kinds of service, not listings.
const services: { label: string; icon: SymbolViewProps["name"] }[] = [
  { label: "Towing", icon: { ios: "truck.box", android: "local_shipping", web: "local_shipping" } },
  { label: "Mechanical repairs", icon: { ios: "wrench.and.screwdriver", android: "build", web: "build" } },
  { label: "Body repair", icon: { ios: "paintbrush", android: "format_paint", web: "format_paint" } },
  { label: "Lockouts and locksmiths", icon: { ios: "key", android: "key", web: "key" } },
  { label: "Glass repair", icon: { ios: "car.window.right", android: "window", web: "window" } },
  { label: "Tires", icon: { ios: "tire", android: "tire_repair", web: "tire_repair" } },
  { label: "Title services", icon: { ios: "doc.text", android: "description", web: "description" } },
  { label: "Auto transport", icon: { ios: "shippingbox", android: "package_2", web: "package_2" } },
  { label: "Dealerships", icon: { ios: "car", android: "directions_car", web: "directions_car" } },
  { label: "Auto brokers", icon: { ios: "person.2", android: "group", web: "group" } },
  { label: "Local auctions", icon: { ios: "hammer", android: "gavel", web: "gavel" } },
  { label: "Insurance", icon: { ios: "shield", android: "shield", web: "shield" } },
  { label: "New auto parts", icon: { ios: "gearshape", android: "settings", web: "settings" } },
  { label: "Used auto parts", icon: { ios: "arrow.3.trianglepath", android: "recycling", web: "recycling" } },
];

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_600SemiBold, Rajdhani_700Bold });
  if (!fontsLoaded && !fontError) return <View className="flex-1 bg-background" />;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{ paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32, paddingHorizontal: 20 }}
    >
      <Text className="font-heading text-[34px] leading-[40px] text-foreground">Your Automotive</Text>
      <Text className="font-heading text-[34px] leading-[40px] text-primary">Command Center</Text>
      <Text className="mt-item font-body text-[15px] leading-[22px] text-muted-foreground">
        Sign-in, nearby businesses and live auctions are not connected in the app yet.
      </Text>

      <View className="mt-group">
        {services.map((service, index) => (
          <View key={service.label} className={`min-h-[52px] flex-row items-center gap-item ${index ? "border-t-hairline border-border" : ""}`}>
            <SymbolView name={service.icon} size={22} tintColor={colors.primary} />
            <Text className="flex-1 font-strong text-[17px] leading-[22px] text-foreground">{service.label}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
