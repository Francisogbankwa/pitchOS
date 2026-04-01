import { useEffect, useState } from "react";
import { View, Text, Pressable, Dimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Polygon, Circle as SvgCircle, Defs, RadialGradient, Stop, Rect } from "react-native-svg";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withSequence,
  withSpring,
  withRepeat,
  Easing,
  FadeIn,
  FadeInDown,
} from "react-native-reanimated";
import { getArchetypeById, CATEGORY_LABELS, type ArchetypeId } from "@/constants/archetypes";
import { playCoachVoice, isVoiceEnabled } from "@/lib/voice";

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");
const GREEN = "#22c55e";
const BG = "#0a1a0a";
const CARD = "#141e14";
const MUTED = "#5a7a5a";
const BORDER = "#1e321e";
const DARK_GREEN = "#0f2f0f";

function hexPoints(cx: number, cy: number, radius: number): string {
  return Array.from({ length: 6 })
    .map((_, i) => {
      const angle = ((i * 60 - 30) * Math.PI) / 180;
      return `${cx + radius * Math.cos(angle)},${cy + radius * Math.sin(angle)}`;
    })
    .join(" ");
}

// Particle burst positions (pre-computed for performance)
const PARTICLES = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * 30 * Math.PI) / 180;
  const dist = 90 + Math.random() * 40;
  return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, delay: i * 60, size: 3 + Math.random() * 4 };
});

export default function ArchetypeUnlockedScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const archetype = getArchetypeById(id as ArchetypeId);

  // Animation values
  const flashOpacity = useSharedValue(0);
  const badgeScale = useSharedValue(0);
  const glowPulse = useSharedValue(0.3);
  const ringScale = useSharedValue(0);
  const ringOpacity = useSharedValue(1);
  const titleOpacity = useSharedValue(0);
  const titleTranslateY = useSharedValue(30);
  const descOpacity = useSharedValue(0);
  const buttonOpacity = useSharedValue(0);

  // Particle animations
  const particleScale = useSharedValue(0);
  const particleOpacity = useSharedValue(0);

  useEffect(() => {
    if (!archetype) return;

    // Phase 1: Green flash (0-500ms)
    flashOpacity.value = withSequence(
      withTiming(0.8, { duration: 200, easing: Easing.out(Easing.cubic) }),
      withTiming(0, { duration: 600, easing: Easing.in(Easing.cubic) })
    );

    // Phase 2: Ring burst (200-800ms)
    ringScale.value = withDelay(200, withTiming(2.5, { duration: 600, easing: Easing.out(Easing.cubic) }));
    ringOpacity.value = withDelay(200, withTiming(0, { duration: 600, easing: Easing.out(Easing.cubic) }));

    // Phase 3: Badge entrance (300ms)
    badgeScale.value = withDelay(
      300,
      withSequence(
        withSpring(1.25, { damping: 6, stiffness: 180 }),
        withSpring(1, { damping: 14, stiffness: 200 })
      )
    );

    // Phase 4: Particles burst (400ms)
    particleScale.value = withDelay(400, withSpring(1, { damping: 10, stiffness: 120 }));
    particleOpacity.value = withDelay(400, withSequence(
      withTiming(1, { duration: 200 }),
      withDelay(600, withTiming(0, { duration: 400 }))
    ));

    // Phase 5: Glow pulse loop (500ms+)
    glowPulse.value = withDelay(
      500,
      withRepeat(withTiming(0.8, { duration: 1200, easing: Easing.inOut(Easing.ease) }), -1, true)
    );

    // Phase 6: Text reveal (700ms)
    titleOpacity.value = withDelay(700, withTiming(1, { duration: 500 }));
    titleTranslateY.value = withDelay(700, withSpring(0, { damping: 14, stiffness: 100 }));

    // Phase 7: Description (900ms)
    descOpacity.value = withDelay(900, withTiming(1, { duration: 500 }));

    // Phase 8: Button (1200ms)
    buttonOpacity.value = withDelay(1200, withTiming(1, { duration: 400 }));

    // CoachOS voice
    if (isVoiceEnabled()) {
      setTimeout(() => {
        playCoachVoice(archetype.coachLine, `unlock-${archetype.id}-${Date.now()}`);
      }, 1000);
    }
  }, [archetype?.id]);

  const flashStyle = useAnimatedStyle(() => ({
    opacity: flashOpacity.value,
  }));

  const badgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: badgeScale.value }],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowPulse.value,
  }));

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ringScale.value }],
    opacity: ringOpacity.value,
  }));

  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleTranslateY.value }],
  }));

  const descStyle = useAnimatedStyle(() => ({
    opacity: descOpacity.value,
  }));

  const buttonStyle = useAnimatedStyle(() => ({
    opacity: buttonOpacity.value,
  }));

  const particleStyle = useAnimatedStyle(() => ({
    opacity: particleOpacity.value,
    transform: [{ scale: particleScale.value }],
  }));

  if (!archetype) {
    return (
      <View style={{ flex: 1, backgroundColor: BG, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: "#fff" }}>Not found</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      {/* Green flash overlay */}
      <Animated.View
        style={[
          { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: GREEN, zIndex: 10 },
          flashStyle,
        ]}
        pointerEvents="none"
      />

      {/* Main content */}
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}>

        {/* Ring burst */}
        <Animated.View
          style={[
            { position: "absolute", width: 160, height: 160, borderRadius: 80, borderWidth: 3, borderColor: GREEN },
            ringStyle,
          ]}
        />

        {/* Glow aura */}
        <Animated.View
          style={[
            {
              position: "absolute",
              width: 220,
              height: 220,
              borderRadius: 110,
              backgroundColor: GREEN + "10",
            },
            glowStyle,
          ]}
        />

        {/* Particle burst */}
        <Animated.View style={[{ position: "absolute" }, particleStyle]}>
          {PARTICLES.map((p, i) => (
            <View
              key={i}
              style={{
                position: "absolute",
                left: p.x - p.size / 2,
                top: p.y - p.size / 2,
                width: p.size,
                height: p.size,
                borderRadius: p.size,
                backgroundColor: GREEN,
              }}
            />
          ))}
        </Animated.View>

        {/* Hex badge */}
        <Animated.View style={[{ alignItems: "center", justifyContent: "center" }, badgeStyle]}>
          <Svg width={160} height={160}>
            {/* Outer glow hex */}
            <Polygon
              points={hexPoints(80, 80, 75)}
              fill={GREEN + "08"}
              stroke={GREEN + "25"}
              strokeWidth={1}
            />
            {/* Main hex */}
            <Polygon
              points={hexPoints(80, 80, 62)}
              fill={DARK_GREEN}
              stroke={GREEN}
              strokeWidth={3}
            />
            {/* Inner accent hex */}
            <Polygon
              points={hexPoints(80, 80, 48)}
              fill="none"
              stroke={GREEN + "20"}
              strokeWidth={1}
            />
          </Svg>
          <View style={{ position: "absolute" }}>
            <Text style={{ fontSize: 48 }}>{archetype.icon}</Text>
          </View>
        </Animated.View>

        {/* Title section */}
        <Animated.View style={[{ alignItems: "center", marginTop: 36 }, titleStyle]}>
          <Text
            style={{
              color: GREEN,
              fontSize: 11,
              fontWeight: "900",
              letterSpacing: 4,
              textTransform: "uppercase",
              marginBottom: 12,
            }}
          >
            ARCHETYPE UNLOCKED
          </Text>
          <Text
            style={{
              color: "#ffffff",
              fontSize: 32,
              fontWeight: "900",
              letterSpacing: 1.5,
              textTransform: "uppercase",
              textAlign: "center",
            }}
          >
            {archetype.name}
          </Text>
        </Animated.View>

        {/* Description */}
        <Animated.View style={[{ alignItems: "center", marginTop: 16 }, descStyle]}>
          <View
            style={{
              backgroundColor: GREEN + "12",
              paddingHorizontal: 14,
              paddingVertical: 5,
              borderRadius: 8,
              marginBottom: 16,
            }}
          >
            <Text style={{ color: GREEN, fontSize: 9, fontWeight: "800", letterSpacing: 2 }}>
              {CATEGORY_LABELS[archetype.category]}
            </Text>
          </View>
          <Text
            style={{
              color: MUTED,
              fontSize: 14,
              textAlign: "center",
              lineHeight: 20,
              maxWidth: 280,
              marginBottom: 20,
            }}
          >
            {archetype.description}
          </Text>

          {/* Coach quote */}
          <View
            style={{
              backgroundColor: CARD,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: BORDER,
              padding: 18,
              width: "100%",
              maxWidth: 300,
            }}
          >
            <Text style={{ color: GREEN, fontSize: 9, fontWeight: "800", letterSpacing: 2, marginBottom: 6 }}>
              COACH SAYS
            </Text>
            <Text style={{ color: "#ffffff", fontSize: 13, fontStyle: "italic", lineHeight: 19 }}>
              "{archetype.coachLine}"
            </Text>
          </View>
        </Animated.View>

        {/* Continue button */}
        <Animated.View style={[{ marginTop: 36, width: "100%", maxWidth: 300 }, buttonStyle]}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => ({
              backgroundColor: pressed ? "#16a34a" : GREEN,
              borderRadius: 16,
              paddingVertical: 18,
              alignItems: "center",
              justifyContent: "center",
              shadowColor: GREEN,
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.4,
              shadowRadius: 12,
              elevation: 8,
            })}
          >
            <Text style={{ color: "#000", fontSize: 16, fontWeight: "900", letterSpacing: 1.5 }}>
              CONTINUE
            </Text>
          </Pressable>

          {/* View in tree link */}
          <Pressable
            onPress={() => {
              router.back();
              setTimeout(() => {
                router.push({
                  pathname: "/archetype-detail",
                  params: { id: archetype.id },
                });
              }, 300);
            }}
            style={{ marginTop: 14, alignItems: "center" }}
          >
            <Text style={{ color: GREEN + "80", fontSize: 12, fontWeight: "600" }}>
              View in Archetype Tree
            </Text>
          </Pressable>
        </Animated.View>
      </View>

      {/* Unlocked date footer */}
      <View style={{ paddingBottom: insets.bottom + 16, alignItems: "center" }}>
        <Text style={{ color: MUTED, fontSize: 10, letterSpacing: 1 }}>
          {new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
        </Text>
      </View>
    </View>
  );
}
