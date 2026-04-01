import { useState } from "react";
import { View, Text, ScrollView, Pressable, Dimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeIn, SlideInUp } from "react-native-reanimated";
import FieldDiagram from "@/components/FieldDiagram";
import { usePremium } from "@/hooks/usePremium";
import { DRILL_LIBRARY, type Difficulty } from "@/constants/drills";
import { ATTRIBUTE_ABBR } from "@/constants/attributes";

const BG = "#0a1a0a";
const CARD = "#141e14";
const GREEN = "#22c55e";
const MUTED = "#5a7a5a";
const WHITE = "#ffffff";
const BORDER = "#1e321e";

const SCREEN_WIDTH = Dimensions.get("window").width;
const DIFFICULTIES: Difficulty[] = ["beginner", "intermediate", "advanced"];
const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner: "BEGINNER",
  intermediate: "INTERMEDIATE",
  advanced: "ADVANCED",
};

export default function DrillDetailScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isDrillFree, triggerPaywall } = usePremium();
  const [difficulty, setDifficulty] = useState<Difficulty>("intermediate");

  const drill = DRILL_LIBRARY.find((d) => d.id === id);

  if (!drill) {
    return (
      <View style={{ flex: 1, backgroundColor: BG, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: WHITE }}>Drill not found</Text>
      </View>
    );
  }

  const isLocked = !isDrillFree(drill.id);
  const variation = drill.variations[difficulty];
  const showEquipment = !(drill.equipment.length === 1 && drill.equipment[0] === "none");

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

      {/* Full-screen lock overlay — tap anywhere to trigger paywall */}
      {isLocked && (
        <Pressable
          onPress={() => triggerPaywall("drill_library_unlock")}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 50,
            backgroundColor: "rgba(10, 26, 10, 0.6)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            style={{
              backgroundColor: "#141e14",
              borderWidth: 1,
              borderColor: GREEN + "60",
              borderRadius: 16,
              padding: 24,
              alignItems: "center",
              gap: 8,
            }}
          >
            <Text style={{ fontSize: 32 }}>🔒</Text>
            <Text style={{ color: WHITE, fontSize: 18, fontWeight: "900", letterSpacing: 0.5 }}>
              PRO DRILL
            </Text>
            <Text style={{ color: MUTED, fontSize: 12, textAlign: "center", maxWidth: 200 }}>
              Tap to unlock all drills with PitchOS PRO
            </Text>
          </View>
        </Pressable>
      )}

      <ScrollView
        contentContainerStyle={{
          alignItems: "center",
          paddingHorizontal: 20,
          paddingTop: 20,
          paddingBottom: insets.bottom + 100,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Field Diagram */}
        <Animated.View entering={FadeIn.duration(500)} style={{ alignItems: "center", marginTop: 20 }}>
          <FieldDiagram
            diagram={drill.fieldDiagram}
            width={SCREEN_WIDTH - 40}
            height={250}
            animated={true}
          />
        </Animated.View>

        {/* Category Badge + Name + Description */}
        <Animated.View entering={SlideInUp.delay(100).duration(400)} style={{ alignItems: "center", marginTop: 24 }}>
          <View
            style={{
              backgroundColor: drill.categoryColor + "20",
              paddingHorizontal: 12,
              paddingVertical: 4,
              borderRadius: 6,
              marginBottom: 10,
            }}
          >
            <Text style={{ color: drill.categoryColor, fontSize: 10, fontWeight: "900", letterSpacing: 2 }}>
              {drill.category}
            </Text>
          </View>

          <Text
            style={{
              color: WHITE,
              fontSize: 24,
              fontWeight: "900",
              letterSpacing: 1,
              textTransform: "uppercase",
              textAlign: "center",
            }}
          >
            {drill.name}
          </Text>
          <Text
            style={{
              color: MUTED,
              fontSize: 13,
              textAlign: "center",
              marginTop: 8,
              lineHeight: 18,
              maxWidth: 300,
            }}
          >
            {drill.description}
          </Text>
        </Animated.View>

        {/* Difficulty Selector */}
        <Animated.View entering={FadeIn.delay(200).duration(400)} style={{ width: "100%", marginTop: 24 }}>
          <View
            style={{
              flexDirection: "row",
              backgroundColor: CARD,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: BORDER,
              overflow: "hidden",
            }}
          >
            {DIFFICULTIES.map((d) => {
              const active = d === difficulty;
              return (
                <Pressable
                  key={d}
                  onPress={() => setDifficulty(d)}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    backgroundColor: active ? GREEN : "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 10,
                  }}
                >
                  <Text
                    style={{
                      color: active ? WHITE : MUTED,
                      fontSize: 10,
                      fontWeight: "900",
                      letterSpacing: 1,
                    }}
                  >
                    {DIFFICULTY_LABELS[d]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>

        {/* Reps / Sets / Rest Row */}
        <Animated.View
          entering={SlideInUp.delay(250).duration(400)}
          style={{
            width: "100%",
            marginTop: 20,
            flexDirection: "row",
            backgroundColor: CARD,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: BORDER,
            padding: 16,
          }}
        >
          {[
            { label: "REPS", value: variation.reps },
            { label: "SETS", value: variation.sets },
            { label: "REST (s)", value: variation.restSeconds },
          ].map((item, i) => (
            <View key={item.label} style={{ flex: 1, alignItems: "center" }}>
              <Text style={{ color: WHITE, fontSize: 24, fontWeight: "900" }}>{item.value}</Text>
              <Text style={{ color: MUTED, fontSize: 10, fontWeight: "700", marginTop: 4 }}>{item.label}</Text>
            </View>
          ))}
        </Animated.View>

        {/* Adjustments */}
        {variation.adjustments ? (
          <Animated.View entering={FadeIn.delay(300).duration(400)} style={{ width: "100%", marginTop: 8, paddingHorizontal: 4 }}>
            <Text style={{ color: MUTED, fontSize: 12, fontStyle: "italic", textAlign: "center" }}>
              {variation.adjustments}
            </Text>
          </Animated.View>
        ) : null}

        {/* Equipment */}
        {showEquipment ? (
          <Animated.View entering={FadeIn.delay(350).duration(400)} style={{ width: "100%", marginTop: 20 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
              {drill.equipment.map((eq) => (
                <View
                  key={eq}
                  style={{
                    backgroundColor: BORDER,
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 8,
                  }}
                >
                  <Text style={{ color: WHITE, fontSize: 12, fontWeight: "600", textTransform: "capitalize" }}>
                    {eq}
                  </Text>
                </View>
              ))}
            </View>
          </Animated.View>
        ) : null}

        {/* Setup Instructions */}
        <Animated.View
          entering={SlideInUp.delay(400).duration(400)}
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
            SETUP
          </Text>
          {drill.setupInstructions.map((step, i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", marginBottom: 12 }}>
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: GREEN,
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: 12,
                  marginTop: 1,
                }}
              >
                <Text style={{ color: WHITE, fontSize: 11, fontWeight: "900" }}>{i + 1}</Text>
              </View>
              <Text style={{ color: WHITE, fontSize: 13, lineHeight: 20, flex: 1 }}>{step}</Text>
            </View>
          ))}
        </Animated.View>

        {/* Execution Steps */}
        <Animated.View
          entering={SlideInUp.delay(450).duration(400)}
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
          <Text style={{ color: MUTED, fontSize: 10, fontWeight: "900", letterSpacing: 2, marginBottom: 16 }}>
            EXECUTION
          </Text>
          {drill.executionSteps.map((step, i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", marginBottom: 12 }}>
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: GREEN,
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: 12,
                  marginTop: 1,
                }}
              >
                <Text style={{ color: WHITE, fontSize: 11, fontWeight: "900" }}>{i + 1}</Text>
              </View>
              <Text style={{ color: WHITE, fontSize: 13, lineHeight: 20, flex: 1 }}>{step}</Text>
            </View>
          ))}
        </Animated.View>

        {/* Coaching Points */}
        <Animated.View
          entering={SlideInUp.delay(500).duration(400)}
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
          <Text style={{ color: MUTED, fontSize: 10, fontWeight: "900", letterSpacing: 2, marginBottom: 16 }}>
            COACHING POINTS
          </Text>
          {drill.coachingPoints.map((point, i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", marginBottom: 10 }}>
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: GREEN,
                  marginRight: 12,
                  marginTop: 6,
                }}
              />
              <Text style={{ color: WHITE, fontSize: 13, lineHeight: 20, flex: 1 }}>{point}</Text>
            </View>
          ))}
        </Animated.View>
      </ScrollView>

      {/* Bottom CTA — fixed */}
      <View
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: insets.bottom + 16,
          backgroundColor: BG,
          borderTopWidth: 1,
          borderTopColor: BORDER,
        }}
      >
        <Pressable
          onPress={() => {
            if (isLocked) {
              triggerPaywall("drill_library_unlock");
              return;
            }
            router.back();
          }}
          style={{
            backgroundColor: isLocked ? MUTED : GREEN,
            paddingVertical: 16,
            borderRadius: 14,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: WHITE, fontSize: 16, fontWeight: "900", letterSpacing: 1 }}>
            {isLocked ? "🔒 UNLOCK WITH PRO" : "START DRILL"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
