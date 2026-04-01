import { View, Text, ScrollView, Pressable } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useArchetypes } from "@/hooks/useArchetypes";
import { usePlayer } from "@/hooks/usePlayer";
import { isPositionEligible } from "@/utils/archetypes";
import {
  ARCHETYPE_DEFINITIONS,
  CATEGORY_ORDER,
  CATEGORY_LABELS,
  type ArchetypeCategory,
  type ArchetypeId,
} from "@/constants/archetypes";
import HexNode from "@/components/HexNode";

const BG = "#0a1a0a";
const CARD = "#141e14";
const GREEN = "#22c55e";
const MUTED = "#5a7a5a";
const WHITE = "#ffffff";
const BORDER = "#1e321e";

export default function ArchetypeTreeScreen() {
  const insets = useSafeAreaInsets();
  const { store } = useArchetypes();
  const { player } = usePlayer();

  const unlockedCount = ARCHETYPE_DEFINITIONS.filter((d) => store[d.id].unlocked).length;
  const totalCount = ARCHETYPE_DEFINITIONS.length;

  const archetypesByCategory = (cat: ArchetypeCategory) =>
    ARCHETYPE_DEFINITIONS.filter((d) => d.category === cat);

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      {/* Header */}
      <View
        style={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 20,
          paddingBottom: 16,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottomWidth: 1,
          borderBottomColor: BORDER,
        }}
      >
        <Pressable onPress={() => router.back()}>
          <Text style={{ color: GREEN, fontSize: 16, fontWeight: "700" }}>← Back</Text>
        </Pressable>
        <Text style={{ color: WHITE, fontSize: 16, fontWeight: "900", letterSpacing: 1 }}>
          ARCHETYPES
        </Text>
        <View
          style={{
            backgroundColor: GREEN + "20",
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 8,
          }}
        >
          <Text style={{ color: GREEN, fontSize: 12, fontWeight: "700" }}>
            {unlockedCount}/{totalCount}
          </Text>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 40, paddingTop: 20 }}
        showsVerticalScrollIndicator={false}
      >
        {CATEGORY_ORDER.map((cat) => {
          const archetypes = archetypesByCategory(cat);
          const isCatEligible = cat === "universal" || archetypes.some((a) =>
            isPositionEligible(player, a.eligiblePositions)
          );

          return (
            <View key={cat} style={{ marginBottom: 28, opacity: isCatEligible ? 1 : 0.35 }}>
              {/* Category label */}
              <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 14 }}>
                <View
                  style={{
                    backgroundColor: isCatEligible ? GREEN + "15" : BORDER,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 6,
                  }}
                >
                  <Text
                    style={{
                      color: isCatEligible ? GREEN : MUTED,
                      fontSize: 10,
                      fontWeight: "900",
                      letterSpacing: 2,
                    }}
                  >
                    {CATEGORY_LABELS[cat]}
                  </Text>
                </View>
                {!isCatEligible && (
                  <Text style={{ color: MUTED, fontSize: 10, marginLeft: 8 }}>
                    Requires matching position
                  </Text>
                )}
              </View>

              {/* Hex nodes row */}
              <View
                style={{
                  backgroundColor: CARD,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: BORDER,
                  padding: 16,
                  flexDirection: "row",
                  flexWrap: "wrap",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                {archetypes.map((a, i) => {
                  const eligible = isPositionEligible(player, a.eligiblePositions);
                  return (
                    <HexNode
                      key={a.id}
                      archetype={a}
                      state={store[a.id]}
                      eligible={eligible}
                      index={i}
                      onPress={() =>
                        router.push({
                          pathname: "/archetype-detail",
                          params: { id: a.id },
                        })
                      }
                    />
                  );
                })}
              </View>
            </View>
          );
        })}

        {/* Legend */}
        <View
          style={{
            backgroundColor: CARD,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: BORDER,
            padding: 16,
            gap: 10,
          }}
        >
          <Text style={{ color: MUTED, fontSize: 10, fontWeight: "700", letterSpacing: 1, marginBottom: 4 }}>
            LEGEND
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: GREEN }} />
            <Text style={{ color: WHITE, fontSize: 11 }}>Unlocked</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: BORDER, backgroundColor: CARD }} />
            <Text style={{ color: WHITE, fontSize: 11 }}>Locked (eligible)</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: MUTED, opacity: 0.3 }} />
            <Text style={{ color: MUTED, fontSize: 11 }}>Requires different position</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
