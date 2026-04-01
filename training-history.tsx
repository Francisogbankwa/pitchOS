import { View, Text, ScrollView, Pressable } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePlayer } from "@/hooks/usePlayer";
import { SESSION_TYPES } from "@/constants/attributes";

const BG = "#0a1a0a";
const CARD = "#141e14";
const GREEN = "#22c55e";
const MUTED = "#5a7a5a";
const WHITE = "#ffffff";
const DIM = "#8aaa8a";
const BORDER = "#1e321e";

const INTENSITY_COLORS: Record<string, string> = {
  low: "#22c55e",
  medium: "#f59e0b",
  high: "#ef4444",
};

function formatDate(ts: number): string {
  const d = new Date(ts);
  const month = d.toLocaleString("default", { month: "short" });
  const day = d.getDate();
  const time = d.toLocaleTimeString("default", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${month} ${day}, ${time}`;
}

function getSessionLabel(id: string): string {
  return SESSION_TYPES.find((s) => s.id === id)?.label ?? id;
}

export default function TrainingHistory() {
  const insets = useSafeAreaInsets();
  const { sessions, player } = usePlayer();

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 }}
      >
        {/* Header */}
        <View
          style={{
            paddingTop: insets.top + 8,
            paddingHorizontal: 20,
            paddingBottom: 20,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View
            style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
          >
            <Pressable onPress={() => router.back()} hitSlop={12}>
              <Text style={{ color: WHITE, fontSize: 22 }}>‹</Text>
            </Pressable>
            <Text
              style={{
                color: WHITE,
                fontSize: 26,
                fontWeight: "900",
                fontStyle: "italic",
              }}
            >
              TRAINING LOG
            </Text>
          </View>
          <View
            style={{
              backgroundColor: "#0f2f0f",
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderWidth: 1,
              borderColor: BORDER,
            }}
          >
            <Text
              style={{
                color: GREEN,
                fontSize: 11,
                fontWeight: "800",
              }}
            >
              {player.totalSessions} Total
            </Text>
          </View>
        </View>

        {/* Summary row */}
        <View
          style={{
            paddingHorizontal: 16,
            flexDirection: "row",
            gap: 10,
            marginBottom: 20,
          }}
        >
          <View
            style={{
              flex: 1,
              backgroundColor: CARD,
              borderRadius: 16,
              padding: 16,
              borderWidth: 1,
              borderColor: BORDER,
            }}
          >
            <Text
              style={{
                color: MUTED,
                fontSize: 9,
                fontWeight: "700",
                letterSpacing: 1,
                textTransform: "uppercase",
                marginBottom: 6,
              }}
            >
              Sessions
            </Text>
            <Text style={{ color: WHITE, fontSize: 28, fontWeight: "900" }}>
              {player.totalSessions}
            </Text>
          </View>
          <View
            style={{
              flex: 1,
              backgroundColor: CARD,
              borderRadius: 16,
              padding: 16,
              borderWidth: 1,
              borderColor: BORDER,
            }}
          >
            <Text
              style={{
                color: MUTED,
                fontSize: 9,
                fontWeight: "700",
                letterSpacing: 1,
                textTransform: "uppercase",
                marginBottom: 6,
              }}
            >
              Total Minutes
            </Text>
            <Text style={{ color: WHITE, fontSize: 28, fontWeight: "900" }}>
              {player.totalMinutes}
            </Text>
          </View>
        </View>

        {/* Sessions list */}
        <View style={{ paddingHorizontal: 16 }}>
          <Text
            style={{
              color: MUTED,
              fontSize: 10,
              fontWeight: "700",
              letterSpacing: 1.5,
              textTransform: "uppercase",
              marginBottom: 10,
              paddingHorizontal: 4,
            }}
          >
            Recent Sessions
          </Text>

          {sessions.length === 0 ? (
            <View
              style={{
                backgroundColor: CARD,
                borderRadius: 20,
                padding: 40,
                alignItems: "center",
                borderWidth: 1,
                borderColor: BORDER,
              }}
            >
              <Text style={{ fontSize: 36, marginBottom: 12 }}>🏃</Text>
              <Text
                style={{
                  color: WHITE,
                  fontSize: 16,
                  fontWeight: "700",
                  marginBottom: 6,
                }}
              >
                No sessions yet
              </Text>
              <Text
                style={{
                  color: MUTED,
                  fontSize: 13,
                  textAlign: "center",
                  lineHeight: 20,
                }}
              >
                Complete your first training to see it here.
              </Text>
              <Pressable
                onPress={() => {
                  router.back();
                  setTimeout(() => router.push("/training-modal"), 200);
                }}
                style={({ pressed }) => ({
                  marginTop: 18,
                  backgroundColor: pressed ? "#16a34a" : GREEN,
                  borderRadius: 12,
                  paddingVertical: 12,
                  paddingHorizontal: 24,
                })}
              >
                <Text
                  style={{ color: "#000", fontWeight: "800", fontSize: 14 }}
                >
                  Start Training
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {sessions.map((s, i) => {
                const totalGain = Object.values(s.attributeGains).reduce(
                  (a, b) => a + b,
                  0
                );
                const xpGained = Math.round(totalGain * 450);

                return (
                  <View
                    key={`${s.timestamp}-${i}`}
                    style={{
                      backgroundColor: CARD,
                      borderRadius: 16,
                      padding: 16,
                      borderWidth: 1,
                      borderColor: BORDER,
                    }}
                  >
                    {/* Top row: type + intensity badge */}
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 10,
                      }}
                    >
                      <Text
                        style={{
                          color: WHITE,
                          fontSize: 15,
                          fontWeight: "700",
                        }}
                      >
                        {getSessionLabel(s.sessionType)}
                      </Text>
                      <View
                        style={{
                          backgroundColor:
                            INTENSITY_COLORS[s.intensity] + "20",
                          borderRadius: 6,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderWidth: 1,
                          borderColor: INTENSITY_COLORS[s.intensity] + "40",
                        }}
                      >
                        <Text
                          style={{
                            color: INTENSITY_COLORS[s.intensity],
                            fontSize: 10,
                            fontWeight: "700",
                            textTransform: "uppercase",
                            letterSpacing: 0.5,
                          }}
                        >
                          {s.intensity}
                        </Text>
                      </View>
                    </View>

                    {/* Stats row */}
                    <View
                      style={{
                        flexDirection: "row",
                        gap: 16,
                        marginBottom: 10,
                      }}
                    >
                      <View>
                        <Text
                          style={{
                            color: MUTED,
                            fontSize: 9,
                            fontWeight: "700",
                            letterSpacing: 1,
                            textTransform: "uppercase",
                            marginBottom: 2,
                          }}
                        >
                          Duration
                        </Text>
                        <Text
                          style={{
                            color: WHITE,
                            fontSize: 15,
                            fontWeight: "800",
                          }}
                        >
                          {s.durationMinutes} min
                        </Text>
                      </View>
                      <View>
                        <Text
                          style={{
                            color: MUTED,
                            fontSize: 9,
                            fontWeight: "700",
                            letterSpacing: 1,
                            textTransform: "uppercase",
                            marginBottom: 2,
                          }}
                        >
                          XP Gained
                        </Text>
                        <Text
                          style={{
                            color: GREEN,
                            fontSize: 15,
                            fontWeight: "800",
                          }}
                        >
                          +{xpGained}
                        </Text>
                      </View>
                    </View>

                    {/* Attribute gains chips */}
                    <View
                      style={{
                        flexDirection: "row",
                        flexWrap: "wrap",
                        gap: 6,
                        marginBottom: 8,
                      }}
                    >
                      {Object.entries(s.attributeGains)
                        .filter(([, v]) => v > 0)
                        .map(([key, val]) => (
                          <View
                            key={key}
                            style={{
                              backgroundColor: "#0f2f0f",
                              borderRadius: 6,
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              flexDirection: "row",
                              gap: 3,
                            }}
                          >
                            <Text
                              style={{
                                color: DIM,
                                fontSize: 10,
                                fontWeight: "600",
                                textTransform: "uppercase",
                              }}
                            >
                              {key}
                            </Text>
                            <Text
                              style={{
                                color: GREEN,
                                fontSize: 10,
                                fontWeight: "800",
                              }}
                            >
                              +{val}
                            </Text>
                          </View>
                        ))}
                    </View>

                    {/* Timestamp */}
                    <Text
                      style={{ color: MUTED, fontSize: 11, fontWeight: "500" }}
                    >
                      {formatDate(s.timestamp)}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
