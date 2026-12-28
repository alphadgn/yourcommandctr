import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
export const palette = {
  light: {
    background: "#f8f9fb",
    foreground: "#111827",
    card: "#ffffff",
    cardForeground: "#111827",
    primary: "#0369a1",
    primaryForeground: "#ffffff",
    secondary: "#e9edf2",
    secondaryForeground: "#111827",
    muted: "#e9edf2",
    mutedForeground: "#525d6e",
    destructive: "#b91c1c",
    destructiveForeground: "#ffffff",
    border: "#dde2e9",
    input: "#e9edf2",
  },
  dark: {
    background: "#0e1015",
    foreground: "#f1f3f6",
    card: "#161a20",
    cardForeground: "#f1f3f6",
    primary: "#0ea5e9",
    primaryForeground: "#04131c",
    secondary: "#21262e",
    secondaryForeground: "#f1f3f6",
    muted: "#21262e",
    mutedForeground: "#97a1b0",
    destructive: "#f87171",
    destructiveForeground: "#1f0606",
    border: "#282e38",
    input: "#21262e",
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};
