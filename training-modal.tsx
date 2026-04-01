import { useState, useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePlayer } from "@/hooks/usePlayer";
import { usePremium } from "@/hooks/usePremium";
import SessionLimitBanner from "@/components/SessionLimitBanner";
import { ATTRIBUTE_KEYS } from "@/constants/attributes";
import {
  SESSION_TYPES,
  INTENSITY_LEVELS,
  AttributeKey,
  Intensity,
  SessionTypeId,
} from "@/constants/attributes";
import { getFatigueStatus } from "@/utils/fatigue";
import { calculateOverallRating } from "@/utils/rating";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withSequence,
  withTiming,
  withDelay,
  Easing,
} from "react-native-reanimated";

const BG = "#0a1a0a";
const CARD = "#142114";
const CARD2 = "#1a2e1a";
const GREEN = "#22c55e";
const MUTED = "#4d7a4d";
const TEXT_C = "#ffffff";
const BORDER = "#2d4a2d";

const DURATIONS = [15, 30, 45, 60, 90];

// ── Animated gain badge ────────────────────────────────────────────────────────
function GainBadge({ label, gain }: { label: string; gain: number }) {
  const scale = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  useEffect(() => {
    scale.value = withSequence(withSpring(1.2), withSpring(1));
  }, []);

  if (gain <= 0) return null;
  return (
    <Animated.View
      style={[
        {
          backgroundColor: "#15401f",
          borderRadius: 8,
          paddingHorizontal: 10,
          paddingVertical: 5,
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
        },
        style,
      ]}
    >
      <Text style={{ color: MUTED, fontSize: 11, fontWeight: "700" }}>{label}</Text>
      <Text style={{ color: GREEN, fontSize: 11, fontWeight: "800" }}>+{gain}</Text>
    </Animated.View>
  );
}

// ── Animated XP Progress Bar ──────────────────────────────────────────────────
function AnimatedXPBar({
  fromPercent,
  toPercent,
}: {
  fromPercent: number;
  toPercent: number;
}) {
  const width = useSharedValue(fromPercent);

  useEffect(() => {
    width.value = withDelay(
      600,
      withTiming(toPercent, { duration: 1200, easing: Easing.out(Easing.cubic) })
    );
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    width: `${width.value}%`,
  }));

  return (
    <View
      style={{
        height: 10,
        backgroundColor: BORDER,
        borderRadius: 5,
        overflow: "hidden",
      }}
    >
      <Animated.View
        style={[
          {
            height: 10,
            backgroundColor: GREEN,
            borderRadius: 5,
          },
          animStyle,
        ]}
      />
    </View>
  );
}

// ── Animated counter ─────────────────────────────────────────────────────────
function AnimatedNumber({ from, to }: { from: number; to: number }) {
  const val = useSharedValue(from);
  const [display, setDisplay] = useState(from);

  useEffect(() => {
    val.value = withDelay(
      600,
      withTiming(to, { duration: 1200, easing: Easing.out(Easing.cubic) })
    );

    // Manual animation for display
    const start = Date.now();
    const dur = 1200;
    const delay = 600;
    const interval = setInterval(() => {
      const elapsed = Date.now() - start - delay;
      if (elapsed < 0) return;
      const progress = Math.min(1, elapsed / dur);
      const eased = 1 - Math.pow(1 - progress, 3); // cubic ease out
      setDisplay(Math.round(from + (to - from) * eased));
      if (progress >= 1) clearInterval(interval);
    }, 30);

    return () => clearInterval(interval);
  }, []);

  return (
    <Text
      style={{
        color: TEXT_C,
        fontSize: 52,
        fontWeight: "900",
        fontStyle: "italic",
      }}
    >
      {display}
    </Text>
  );
}

// ── Rating change arrow ──────────────────────────────────────────────────────
function RatingArrow({ diff }: { diff: number }) {
  const scale = useSharedValue(0);

  useEffect(() => {
    scale.value = withDelay(1600, withSpring(1, { damping: 10 }));
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: scale.value,
  }));

  if (diff === 0) return null;

  const isUp = diff > 0;
  return (
    <Animated.View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: isUp ? "#0f2f0f" : "#2f0f0f",
          borderRadius: 10,
          paddingHorizontal: 12,
          paddingVertical: 6,
          gap: 4,
        },
        animStyle,
      ]}
    >
      <Text
        style={{
          color: isUp ? GREEN : "#ef4444",
          fontSize: 18,
          fontWeight: "900",
        }}
      >
        {isUp ? "▲" : "▼"}
      </Text>
      <Text
        style={{
          color: isUp ? GREEN : "#ef4444",
          fontSize: 16,
          fontWeight: "800",
        }}
      >
        {isUp ? "+" : ""}
        {diff}
      </Text>
    </Animated.View>
  );
}

// ── Result Screen ────────────────────────────────────────────────────────────
function ResultScreen({
  gains,
  newFatigue,
  prevOverall,
  newOverall,
  insets,
}: {
  gains: Record<AttributeKey, number>;
  newFatigue: number;
  prevOverall: number;
  newOverall: number;
  insets: { top: number };
}) {
  const { suggestionText: recovery } = getFatigueStatus(newFatigue);
  const gainEntries = Object.entries(gains).filter(([, v]) => v > 0);
  const diff = newOverall - prevOverall;
  const totalGain = Object.values(gains).reduce((a, b) => a + b, 0);
  const xpGained = Math.round(totalGain * 450);

  // XP bar calculation
  const XP_PER_LEVEL = 1200;
  const rawAvgPrev = prevOverall; // simplified
  const prevXPPercent = Math.round(((rawAvgPrev % 1) || 0.7) * 100); // start at ~70%
  const xpPercent = Math.min(100, prevXPPercent + Math.round((xpGained / XP_PER_LEVEL) * 100));

  // Fade-in for sections
  const headerOpacity = useSharedValue(0);
  const contentOpacity = useSharedValue(0);

  useEffect(() => {
    headerOpacity.value = withTiming(1, { duration: 500 });
    contentOpacity.value = withDelay(300, withTiming(1, { duration: 500 }));
  }, []);

  const headerStyle = useAnimatedStyle(() => ({
    opacity: headerOpacity.value,
    transform: [{ translateY: (1 - headerOpacity.value) * 20 }],
  }));

  const contentStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
    transform: [{ translateY: (1 - contentOpacity.value) * 15 }],
  }));

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: BG,
        paddingTop: insets.top + 16,
        paddingHorizontal: 24,
      }}
    >
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Header */}
        <Animated.View style={[{ alignItems: "center", marginBottom: 28 }, headerStyle]}>
          <Text style={{ fontSize: 48, marginBottom: 8 }}>⚡</Text>
          <Text
            style={{
              color: TEXT_C,
              fontSize: 26,
              fontWeight: "900",
              fontStyle: "italic",
            }}
          >
            SESSION COMPLETE
          </Text>
          <Text
            style={{ color: MUTED, fontSize: 14, marginTop: 6 }}
          >
            Great work. Here's your progress.
          </Text>
        </Animated.View>

        {/* OVR Rating with animation */}
        <Animated.View
          style={[
            {
              backgroundColor: CARD,
              borderRadius: 20,
              padding: 24,
              marginBottom: 16,
              alignItems: "center",
              borderWidth: 1,
              borderColor: BORDER,
            },
            contentStyle,
          ]}
        >
          <Text
            style={{
              color: MUTED,
              fontSize: 10,
              fontWeight: "700",
              letterSpacing: 1.5,
              textTransform: "uppercase",
              marginBottom: 8,
            }}
          >
            Overall Rating
          </Text>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginBottom: 12,
            }}
          >
            <AnimatedNumber from={prevOverall} to={newOverall} />
            <RatingArrow diff={diff} />
          </View>

          {/* XP Progress bar */}
          <View style={{ width: "100%" }}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginBottom: 6,
              }}
            >
              <Text
                style={{
                  color: MUTED,
                  fontSize: 10,
                  fontWeight: "700",
                  letterSpacing: 1,
                  textTransform: "uppercase",
                }}
              >
                XP Progress
              </Text>
              <Text
                style={{ color: GREEN, fontSize: 12, fontWeight: "800" }}
              >
                +{xpGained} XP
              </Text>
            </View>
            <AnimatedXPBar fromPercent={prevXPPercent} toPercent={xpPercent} />
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginTop: 6,
              }}
            >
              <Text style={{ color: MUTED, fontSize: 10, fontWeight: "600" }}>
                LV. {prevOverall}
              </Text>
              <Text style={{ color: MUTED, fontSize: 10, fontWeight: "600" }}>
                NEXT: LV. {prevOverall + 1}
              </Text>
            </View>
          </View>
        </Animated.View>

        {/* Attribute Gains */}
        <Animated.View
          style={[
            {
              backgroundColor: CARD,
              borderRadius: 20,
              padding: 18,
              marginBottom: 16,
              borderWidth: 1,
              borderColor: BORDER,
            },
            contentStyle,
          ]}
        >
          <Text
            style={{
              color: MUTED,
              fontSize: 11,
              fontWeight: "700",
              letterSpacing: 1.2,
              textTransform: "uppercase",
              marginBottom: 12,
            }}
          >
            Attribute Gains
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {gainEntries.map(([key, val]) => (
              <GainBadge key={key} label={key.toUpperCase()} gain={val} />
            ))}
            {gainEntries.length === 0 && (
              <Text style={{ color: MUTED, fontSize: 13 }}>
                High fatigue reduced gains. Rest up!
              </Text>
            )}
          </View>
        </Animated.View>

        {/* Recovery */}
        <Animated.View
          style={[
            {
              backgroundColor: CARD2,
              borderRadius: 20,
              padding: 18,
              marginBottom: 32,
              borderWidth: 1,
              borderColor: BORDER,
            },
            contentStyle,
          ]}
        >
          <Text
            style={{
              color: MUTED,
              fontSize: 11,
              fontWeight: "700",
              letterSpacing: 1.2,
              textTransform: "uppercase",
              marginBottom: 8,
            }}
          >
            Recovery Advice
          </Text>
          <Text style={{ color: TEXT_C, fontSize: 15, lineHeight: 22 }}>
            {recovery}
          </Text>
        </Animated.View>

        {/* Back button */}
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => ({
            backgroundColor: pressed ? "#16a34a" : GREEN,
            borderRadius: 16,
            paddingVertical: 18,
            alignItems: "center",
            shadowColor: GREEN,
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
            elevation: 6,
          })}
        >
          <Text
            style={{ color: "#000", fontWeight: "900", fontSize: 16, letterSpacing: 1 }}
          >
            BACK TO DASHBOARD
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

export default function TrainingModal() {
  const insets = useSafeAreaInsets();
  const { player, completeTraining } = usePlayer();
  const { canLogSession, triggerPaywall } = usePremium();

  const [sessionType, setSessionType] = useState<SessionTypeId>("general");
  const [intensity, setIntensity] = useState<Intensity>("medium");
  const [duration, setDuration] = useState(45);
  // Result state no longer needed — we navigate to performance-detail instead

  const { suggestionText } = getFatigueStatus(player.fatigue);

  function handleComplete() {
    // Check session limit for free users
    if (!canLogSession) {
      triggerPaywall("session_limit_hit");
      return;
    }

    // Capture before
    const prevAttrs = {
      pace: player.pace,
      shooting: player.shooting,
      passing: player.passing,
      dribbling: player.dribbling,
      defending: player.defending,
      physical: player.physical,
    };
    const prevOverall = calculateOverallRating(prevAttrs);

    const res = completeTraining(sessionType, intensity, duration);

    // Calculate new overall from applied gains
    const newAttrs: Record<AttributeKey, number> = { ...prevAttrs };
    for (const k of ATTRIBUTE_KEYS) {
      newAttrs[k] = Math.min(99, prevAttrs[k] + (res.gains[k] ?? 0));
    }
    const newOverall = calculateOverallRating(newAttrs);

    // Navigate to performance-detail with progression data
    router.replace({
      pathname: "/performance-detail",
      params: {
        prevOverall: prevOverall.toString(),
        newOverall: newOverall.toString(),
        gains: JSON.stringify(res.gains),
        newFatigue: res.newFatigue.toString(),
        fromTraining: "true",
      },
    });
  }

  // ── Form ─────────────────────────────────────────────────────────────────────
  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <ScrollView
        contentContainerStyle={{ padding: 24, paddingTop: insets.top + 16, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 28 }}>
          <Text style={{ color: TEXT_C, fontSize: 22, fontWeight: "900" }}>Log Training</Text>
          <Pressable onPress={() => router.back()}>
            <Text style={{ color: MUTED, fontSize: 15 }}>Cancel</Text>
          </Pressable>
        </View>

        {/* Session limit */}
        <SessionLimitBanner />

        {/* Suggestion banner */}
        <View style={{ backgroundColor: "#15401f", borderRadius: 12, padding: 14, marginBottom: 24, borderWidth: 1, borderColor: "#2d6b2d" }}>
          <Text style={{ color: GREEN, fontSize: 11, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", marginBottom: 4 }}>
            Today's Focus
          </Text>
          <Text style={{ color: TEXT_C, fontSize: 13, lineHeight: 20 }}>{suggestionText}</Text>
        </View>

        {/* Session Type */}
        <Text style={{ color: MUTED, fontSize: 11, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 12 }}>
          Session Type
        </Text>
        <View style={{ gap: 8, marginBottom: 24 }}>
          {SESSION_TYPES.map((s) => (
            <Pressable
              key={s.id}
              onPress={() => setSessionType(s.id)}
              style={{
                backgroundColor: sessionType === s.id ? "#15401f" : CARD,
                borderRadius: 12,
                padding: 14,
                borderWidth: 1,
                borderColor: sessionType === s.id ? GREEN : BORDER,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text style={{ color: TEXT_C, fontSize: 15, fontWeight: sessionType === s.id ? "700" : "400" }}>
                {s.label}
              </Text>
              {sessionType === s.id && (
                <Text style={{ color: GREEN, fontSize: 16 }}>✓</Text>
              )}
            </Pressable>
          ))}
        </View>

        {/* Intensity — swipe/tap toggle */}
        <Text style={{ color: MUTED, fontSize: 11, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 12 }}>
          Intensity
        </Text>
        <View
          style={{
            backgroundColor: CARD,
            borderRadius: 16,
            padding: 4,
            flexDirection: "row",
            marginBottom: 12,
            borderWidth: 1,
            borderColor: BORDER,
          }}
        >
          {INTENSITY_LEVELS.map((lvl) => {
            const selected = intensity === lvl.id;
            return (
              <Pressable
                key={lvl.id}
                onPress={() => setIntensity(lvl.id)}
                style={{
                  flex: 1,
                  backgroundColor: selected ? "#15401f" : "transparent",
                  borderRadius: 12,
                  paddingVertical: 14,
                  alignItems: "center",
                  borderWidth: selected ? 1 : 0,
                  borderColor: selected ? lvl.color : "transparent",
                }}
              >
                <Text
                  style={{
                    color: selected ? lvl.color : MUTED,
                    fontWeight: "800",
                    fontSize: 14,
                    letterSpacing: 0.5,
                  }}
                >
                  {lvl.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {/* Intensity description */}
        <View style={{ marginBottom: 24 }}>
          <Text style={{ color: MUTED, fontSize: 12, textAlign: "center" }}>
            {intensity === "low"
              ? "🟢  Recovery pace — low impact, focus on technique"
              : intensity === "medium"
              ? "🟡  Standard session — moderate effort, balanced gains"
              : "🔴  Elite intensity — max effort, higher fatigue"}
          </Text>
        </View>

        {/* Duration */}
        <Text style={{ color: MUTED, fontSize: 11, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 12 }}>
          Duration (minutes)
        </Text>
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 36 }}>
          {DURATIONS.map((d) => (
            <Pressable
              key={d}
              onPress={() => setDuration(d)}
              style={{
                flex: 1,
                backgroundColor: duration === d ? "#15401f" : CARD,
                borderRadius: 10,
                paddingVertical: 12,
                alignItems: "center",
                borderWidth: 1,
                borderColor: duration === d ? GREEN : BORDER,
              }}
            >
              <Text style={{ color: duration === d ? GREEN : MUTED, fontWeight: "700", fontSize: 13 }}>
                {d}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Submit */}
        <Pressable
          onPress={handleComplete}
          style={({ pressed }) => ({
            backgroundColor: GREEN,
            borderRadius: 14,
            paddingVertical: 16,
            alignItems: "center",
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Text style={{ color: "#000", fontWeight: "800", fontSize: 16 }}>
            Training Completed ⚡
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
