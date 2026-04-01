import "react-native-reanimated";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View, ActivityIndicator } from "react-native";
import { PlayerProvider, usePlayer } from "@/hooks/usePlayer";
import { ArchetypeProvider } from "@/hooks/useArchetypes";
import { PremiumProvider } from "@/hooks/usePremium";
import OnboardingFlow from "@/components/OnboardingFlow";
import ArchetypeCelebration from "@/components/ArchetypeCelebration";
import { useEffect } from "react";

// ── Lazy-load Clerk + Convex (requires native modules / dev build) ──────────
let ClerkProvider: any = null;
let useAuth: (() => { isLoaded: boolean; isSignedIn: boolean | undefined }) | null = null;
let ConvexProviderWithClerk: any = null;
let ConvexReactClient: any = null;
let tokenCache: any = null;
let convex: any = null;
let HAS_NATIVE_AUTH = false;

try {
  const clerk = require("@clerk/clerk-expo");
  ClerkProvider = clerk.ClerkProvider;
  useAuth = clerk.useAuth;

  const convexClerk = require("convex/react-clerk");
  ConvexProviderWithClerk = convexClerk.ConvexProviderWithClerk;

  const convexReact = require("convex/react");
  ConvexReactClient = convexReact.ConvexReactClient;

  tokenCache = require("@/lib/token-cache").tokenCache;

  convex = new ConvexReactClient(process.env.EXPO_PUBLIC_CONVEX_URL!);
  HAS_NATIVE_AUTH = true;
} catch (e) {
  console.warn("Native auth modules not available — running in local-only mode");
  HAS_NATIVE_AUTH = false;
}

// ── Loading screen ───────────────────────────────────────────────────────────
function LoadingScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: "#0a1a0a", alignItems: "center", justifyContent: "center" }}>
      <ActivityIndicator color="#22c55e" size="large" />
    </View>
  );
}

// ── Auth gate: redirects to auth screens if not signed in ────────────────────
function AuthGate() {
  if (!useAuth) return null;
  const { isLoaded, isSignedIn } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isLoaded) return;

    const inAuthGroup = segments[0] === "(auth)";

    if (!isSignedIn && !inAuthGroup) {
      router.replace("/(auth)/sign-in");
    } else if (isSignedIn && inAuthGroup) {
      router.replace("/(tabs)");
    }
  }, [isLoaded, isSignedIn, segments]);

  if (!isLoaded) return <LoadingScreen />;

  return null;
}

// ── App gate: onboarding check ───────────────────────────────────────────────
function AppGateWithAuth() {
  if (!useAuth) return null;
  const { loading, onboardingComplete } = usePlayer();
  const { isSignedIn } = useAuth();

  if (!isSignedIn) {
    return (
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
      </Stack>
    );
  }

  if (loading) return <LoadingScreen />;

  if (!onboardingComplete) {
    return <OnboardingFlow />;
  }

  return (
    <ArchetypeProvider>
      <PremiumProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="training-modal"
            options={{ presentation: "modal" }}
          />
          <Stack.Screen
            name="training-history"
            options={{ presentation: "modal", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="performance-detail"
            options={{ presentation: "modal", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="coach"
            options={{ presentation: "modal", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="drill-detail"
            options={{ presentation: "modal", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="session"
            options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }}
          />
          <Stack.Screen
            name="archetype-tree"
            options={{ presentation: "modal", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="archetype-detail"
            options={{ presentation: "modal", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="archetype-unlocked"
            options={{ presentation: "fullScreenModal", animation: "fade" }}
          />
        </Stack>
        <ArchetypeCelebration />
      </PremiumProvider>
    </ArchetypeProvider>
  );
}

// ── App gate: no auth (local-only / Expo Go mode) ────────────────────────────
function AppGateLocal() {
  const { loading, onboardingComplete } = usePlayer();

  if (loading) return <LoadingScreen />;

  if (!onboardingComplete) {
    return <OnboardingFlow />;
  }

  return (
    <ArchetypeProvider>
      <PremiumProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="training-modal"
            options={{ presentation: "modal" }}
          />
          <Stack.Screen
            name="training-history"
            options={{ presentation: "modal", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="performance-detail"
            options={{ presentation: "modal", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="coach"
            options={{ presentation: "modal", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="drill-detail"
            options={{ presentation: "modal", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="session"
            options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }}
          />
          <Stack.Screen
            name="archetype-tree"
            options={{ presentation: "modal", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="archetype-detail"
            options={{ presentation: "modal", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="archetype-unlocked"
            options={{ presentation: "fullScreenModal", animation: "fade" }}
          />
        </Stack>
        <ArchetypeCelebration />
      </PremiumProvider>
    </ArchetypeProvider>
  );
}

// ── Superwall init (triggers configure at import time via lib/superwall.ts) ──
import "@/lib/superwall";

// ── Root layout ──────────────────────────────────────────────────────────────
export default function RootLayout() {

  // If native auth is available (dev build), wrap with Clerk + Convex
  if (HAS_NATIVE_AUTH && ClerkProvider && ConvexProviderWithClerk) {
    return (
      <ClerkProvider
        publishableKey={process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!}
        tokenCache={tokenCache}
      >
        <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
          <PlayerProvider>
            <AuthGate />
            <AppGateWithAuth />
            <StatusBar style="light" />
          </PlayerProvider>
        </ConvexProviderWithClerk>
      </ClerkProvider>
    );
  }

  // Local-only mode (Expo Go / no native modules)
  return (
    <PlayerProvider>
      <AppGateLocal />
      <StatusBar style="light" />
    </PlayerProvider>
  );
}
