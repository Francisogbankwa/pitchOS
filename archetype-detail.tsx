import { View, Text, ScrollView, Pressable } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Polygon } from "react-native-svg";
import Animated, { FadeIn, SlideInUp } from "react-native-reanimated";
import { useArchetypes } from "@/hooks/useArchetypes";
import { usePlayer } from "@/hooks/usePlayer";
import {
  getArchetypeById,
  CATEGORY_LABELS,
  type ArchetypeId,
} from "@/constants/archetypes";
import { isPositionEligible, countSessionsByType, getMatchesAtPositions, computeConsecutiveTrainingDays } from "@/utils/archetypes";
import { POSITION_GROUPS } from "@/constants/archetypes";

const BG = "#0a1a0a";
const CARD = "#141e14";
const GREEN = "#22c55e";
const MUTED = "#5a7a5a";
const WHITE = "#ffffff";
const BORDER = "#1e321e";
const DARK_GREEN = "#0f2f0f";

function hexPoints(cx: number, cy: number, radius: number): string {
  return Array.from({ length: 6 })
    .map((_, i) => {
      const angle = ((i * 60 - 30) * Math.PI) / 180;
      const x = cx + radius * Math.cos(angle);
      const y = cy + radius * Math.sin(angle);
      return `${x},${y}`;
    })
    .join(" ");
}

function ProgressBar({ label, current, target }: { label: string; current: number; target: number }) {
  const progress = Math.min(1, current / target);
  const done = current >= target;
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
        <Text style={{ color: done ? GREEN : WHITE, fontSize: 12, fontWeight: "600" }}>{label}</Text>
        <Text style={{ color: done ? GREEN : MUTED, fontSize: 12, fontWeight: "700" }}>
          {Math.min(current, target)}/{target} {done ? "✓" : ""}
        </Text>
      </View>
      <View style={{ height: 6, backgroundColor: BORDER, borderRadius: 3 }}>
        <View
          style={{
            height: 6,
            width: `${Math.round(progress * 100)}%`,
            backgroundColor: done ? GREEN : GREEN + "80",
            borderRadius: 3,
          }}
        />
      </View>
    </View>
  );
}

export default function ArchetypeDetailScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { store } = useArchetypes();
  const { player, sessions, matches } = usePlayer();

  const archetype = getArchetypeById(id as ArchetypeId);
  if (!archetype) {
    return (
      <View style={{ flex: 1, backgroundColor: BG, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: WHITE }}>Archetype not found</Text>
      </View>
    );
  }

  const state = store[archetype.id];
  const eligible = isPositionEligible(player, archetype.eligiblePositions);

  // Build condition breakdowns
  const conditions: { label: string; current: number; target: number }[] = [];

  switch (archetype.id) {
    case "iron_engine":
      conditions.push({ label: "Consecutive training days", current: computeConsecutiveTrainingDays(sessions), target: 14 });
      break;
    case "grinder":
      conditions.push({ label: "Total training sessions", current: player.totalSessions, target: 50 });
      break;
    case "all_rounder":
      conditions.push(
        { label: "Pace", current: Math.round(player.pace), target: 70 },
        { label: "Shooting", current: Math.round(player.shooting), target: 70 },
        { label: "Passing", current: Math.round(player.passing), target: 70 },
        { label: "Dribbling", current: Math.round(player.dribbling), target: 70 },
        { label: "Defending", current: Math.round(player.defending), target: 70 },
        { label: "Physical", current: Math.round(player.physical), target: 70 },
      );
      break;
    case "speedster":
      conditions.push(
        { label: "Speed sessions", current: countSessionsByType(sessions, "speed"), target: 8 },
        { label: "Pace stat", current: Math.round(player.pace), target: 83 },
      );
      break;
    case "clinical_finisher": {
      const atkMatches = getMatchesAtPositions(matches, [...POSITION_GROUPS.attacker]);
      const totalGoals = atkMatches.reduce((s, m) => s + m.goals, 0);
      const avgRating = atkMatches.length > 0 ? atkMatches.reduce((s, m) => s + m.rating, 0) / atkMatches.length : 0;
      conditions.push(
        { label: "Goals (attacker matches)", current: totalGoals, target: 10 },
        { label: "Avg match rating", current: Math.round(avgRating * 10) / 10, target: 7.0 },
      );
      break;
    }
    case "flair_dribbler":
      conditions.push(
        { label: "Dribbling sessions", current: countSessionsByType(sessions, "dribbling"), target: 12 },
        { label: "Dribbling stat", current: Math.round(player.dribbling), target: 85 },
      );
      break;
    case "poacher":
      conditions.push({ label: "Matches with 2+ goals", current: matches.filter((m) => m.goals >= 2).length, target: 3 });
      break;
    case "playmaker":
      conditions.push(
        { label: "Total assists", current: matches.reduce((s, m) => s + m.assists, 0), target: 8 },
        { label: "Passing sessions", current: countSessionsByType(sessions, "passing"), target: 10 },
      );
      break;
    case "box_to_box":
      conditions.push(
        { label: "Min attribute (all ≥65)", current: Math.round(Math.min(player.pace, player.shooting, player.passing, player.dribbling, player.defending, player.physical)), target: 65 },
        { label: "Physical", current: Math.round(player.physical), target: 70 },
        { label: "Passing", current: Math.round(player.passing), target: 70 },
      );
      break;
    case "metronome":
      conditions.push(
        { label: "Passing sessions", current: countSessionsByType(sessions, "passing"), target: 15 },
        { label: "Passing stat", current: Math.round(player.passing), target: 75 },
      );
      break;
    case "defensive_anchor": {
      const defMatches = getMatchesAtPositions(matches, [...POSITION_GROUPS.defender]);
      conditions.push(
        { label: "Strong defensive matches (7+ rating)", current: defMatches.filter((m) => m.rating >= 7).length, target: 5 },
        { label: "Defending sessions", current: countSessionsByType(sessions, "defending"), target: 8 },
      );
      break;
    }
    case "the_wall":
      conditions.push(
        { label: "Defending stat", current: Math.round(player.defending), target: 80 },
        { label: "Physical stat", current: Math.round(player.physical), target: 75 },
      );
      break;
    case "modern_fullback":
      conditions.push(
        { label: "Pace", current: Math.round(player.pace), target: 72 },
        { label: "Passing", current: Math.round(player.passing), target: 65 },
        { label: "Dribbling", current: Math.round(player.dribbling), target: 60 },
      );
      break;
    case "destroyer":
      conditions.push(
        { label: "Defending sessions", current: countSessionsByType(sessions, "defending"), target: 10 },
        { label: "Physical stat", current: Math.round(player.physical), target: 78 },
      );
      break;
    case "shot_stopper": {
      const gkMatches = getMatchesAtPositions(matches, [...POSITION_GROUPS.goalkeeper]);
      conditions.push(
        { label: "GK matches with 7+ rating", current: gkMatches.filter((m) => m.rating >= 7).length, target: 8 },
      );
      break;
    }
    case "sweeper_keeper":
      conditions.push(
        { label: "Pace", current: Math.round(player.pace), target: 60 },
        { label: "Passing", current: Math.round(player.passing), target: 62 },
      );
      break;
  }

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      {/* Header */}
      <View
        style={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 20,
          paddingBottom: 12,
          borderBottomWidth: 1,
          borderBottomColor: BORDER,
        }}
      >
        <Pressable onPress={() => router.back()}>
          <Text style={{ color: GREEN, fontSize: 16, fontWeight: "700" }}>← Back</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{
          alignItems: "center",
          paddingHorizontal: 20,
          paddingTop: 32,
          paddingBottom: insets.bottom + 40,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Big hex badge */}
        <Animated.View entering={FadeIn.duration(500)} style={{ alignItems: "center", justifyContent: "center" }}>
          <Svg width={130} height={130}>
            <Polygon
              points={hexPoints(65, 65, 58)}
              fill={state.unlocked ? DARK_GREEN : CARD}
              stroke={state.unlocked ? GREEN : BORDER}
              strokeWidth={state.unlocked ? 2.5 : 1}
            />
          </Svg>
          <View style={{ position: "absolute" }}>
            <Text style={{ fontSize: 38 }}>{archetype.icon}</Text>
          </View>
        </Animated.View>

        {/* Name + category */}
        <Animated.View entering={SlideInUp.delay(100).duration(400)} style={{ alignItems: "center", marginTop: 20 }}>
          <View
            style={{
              backgroundColor: state.unlocked ? GREEN + "20" : BORDER,
              paddingHorizontal: 10,
              paddingVertical: 3,
              borderRadius: 6,
              marginBottom: 10,
            }}
          >
            <Text style={{ color: state.unlocked ? GREEN : MUTED, fontSize: 9, fontWeight: "900", letterSpacing: 2 }}>
              {CATEGORY_LABELS[archetype.category]}
            </Text>
          </View>

          <Text style={{ color: WHITE, fontSize: 26, fontWeight: "900", letterSpacing: 1, textTransform: "uppercase" }}>
            {archetype.name}
          </Text>
          <Text style={{ color: MUTED, fontSize: 13, textAlign: "center", marginTop: 8, lineHeight: 18, maxWidth: 280 }}>
            {archetype.description}
          </Text>
        </Animated.View>

        {/* Status badge */}
        <Animated.View entering={FadeIn.delay(200).duration(400)} style={{ marginTop: 20 }}>
          {state.unlocked ? (
            <View style={{ backgroundColor: GREEN + "20", paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: GREEN + "40" }}>
              <Text style={{ color: GREEN, fontSize: 12, fontWeight: "700" }}>
                UNLOCKED {state.unlockedAt ? `· ${new Date(state.unlockedAt).toLocaleDateString()}` : ""}
              </Text>
            </View>
          ) : !eligible ? (
            <View style={{ backgroundColor: BORDER, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10 }}>
              <Text style={{ color: MUTED, fontSize: 12, fontWeight: "700" }}>POSITION NOT ELIGIBLE</Text>
            </View>
          ) : (
            <View style={{ backgroundColor: CARD, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: BORDER }}>
              <Text style={{ color: WHITE, fontSize: 12, fontWeight: "700" }}>
                {Math.round(state.progress * 100)}% COMPLETE
              </Text>
            </View>
          )}
        </Animated.View>

        {/* Conditions breakdown */}
        <Animated.View
          entering={SlideInUp.delay(300).duration(400)}
          style={{
            width: "100%",
            marginTop: 28,
            backgroundColor: CARD,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: BORDER,
            padding: 20,
          }}
        >
          <Text style={{ color: MUTED, fontSize: 10, fontWeight: "900", letterSpacing: 2, marginBottom: 16 }}>
            REQUIREMENTS
          </Text>
          {conditions.map((c, i) => (
            <ProgressBar key={i} label={c.label} current={c.current} target={c.target} />
          ))}

          {/* OR indicator for archetypes with OR conditions */}
          {(archetype.id === "speedster" || archetype.id === "flair_dribbler" || archetype.id === "playmaker") && (
            <Text style={{ color: MUTED, fontSize: 10, textAlign: "center", marginTop: 4 }}>
              Complete ANY condition above to unlock
            </Text>
          )}
        </Animated.View>

        {/* Coach quote */}
        <Animated.View
          entering={FadeIn.delay(400).duration(400)}
          style={{
            width: "100%",
            marginTop: 16,
            backgroundColor: CARD,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: BORDER,
            padding: 20,
          }}
        >
          <Text style={{ color: MUTED, fontSize: 10, fontWeight: "900", letterSpacing: 2, marginBottom: 8 }}>
            COACH SAYS
          </Text>
          <Text style={{ color: WHITE, fontSize: 14, fontStyle: "italic", lineHeight: 20 }}>
            "{archetype.coachLine}"
          </Text>
        </Animated.View>

        {/* Eligible positions */}
        <Animated.View
          entering={FadeIn.delay(500).duration(400)}
          style={{
            width: "100%",
            marginTop: 16,
            backgroundColor: CARD,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: BORDER,
            padding: 20,
          }}
        >
          <Text style={{ color: MUTED, fontSize: 10, fontWeight: "900", letterSpacing: 2, marginBottom: 10 }}>
            ELIGIBLE POSITIONS
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {archetype.eligiblePositions.map((pos) => {
              const isPlayerPos = player.primaryPosition === pos || player.secondaryPositions.includes(pos);
              return (
                <View
                  key={pos}
                  style={{
                    backgroundColor: isPlayerPos ? GREEN + "20" : BORDER,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 6,
                    borderWidth: isPlayerPos ? 1 : 0,
                    borderColor: GREEN + "40",
                  }}
                >
                  <Text style={{ color: isPlayerPos ? GREEN : MUTED, fontSize: 11, fontWeight: "700" }}>{pos}</Text>
                </View>
              );
            })}
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}
