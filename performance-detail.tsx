import { useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, Dimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePlayer } from "@/hooks/usePlayer";
import { useArchetypes } from "@/hooks/useArchetypes";
import { getArchetypeById } from "@/constants/archetypes";
import { ATTRIBUTE_KEYS, ATTRIBUTE_LABELS, type AttributeKey } from "@/constants/attributes";
import { calculateOverallRating, ratingTier } from "@/utils/rating";
import { getFatigueStatus } from "@/utils/fatigue";
import Svg, { Polygon, Line, Circle as SvgCircle } from "react-native-svg";
import Animated, {
  useSharedValue,
  useAnimatedProps,
  withTiming,
  withDelay,
  Easing,
  useAnimatedStyle,
  withSpring,
  withSequence,
  withRepeat,
  FadeIn,
  FadeOut,
  SlideInUp,
  ZoomIn,
} from "react-native-reanimated";

const BG = "#0a1a0a";
const CARD = "#141e14";
const GREEN = "#22c55e";
const MUTED = "#5a7a5a";
const WHITE = "#ffffff";
const DIM = "#8aaa8a";
const BORDER = "#1e321e";
const GRID = "#1a2c1a";

// ── Radar setup ──────────────────────────────────────────────────────────────
const RADAR_LABELS: { key: AttributeKey; label: string }[] = [
  { key: "pace", label: "PACE" },
  { key: "shooting", label: "SHOOTING" },
  { key: "passing", label: "PASSING" },
  { key: "dribbling", label: "DRIBBLING" },
  { key: "defending", label: "DEFENDING" },
  { key: "physical", label: "PHYSICAL" },
];

const CHART_SIZE = 260;
const CX = CHART_SIZE / 2;
const CY = CHART_SIZE / 2;
const R = 95;

function polarToXY(angleDeg: number, radius: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: CX + radius * Math.cos(rad), y: CY + radius * Math.sin(rad) };
}

function hexPoints(radius: number): string {
  return Array.from({ length: 6 })
    .map((_, i) => {
      const { x, y } = polarToXY(i * 60, radius);
      return `${x},${y}`;
    })
    .join(" ");
}

// ── Animated radar chart ─────────────────────────────────────────────────────
const AnimatedPolygon = Animated.createAnimatedComponent(Polygon);
const AnimatedCircle = Animated.createAnimatedComponent(SvgCircle);
const AnimatedLine = Animated.createAnimatedComponent(Line);

function AnimatedRadarChart({ attrs }: { attrs: Record<AttributeKey, number> }) {
  const progress = useSharedValue(0);
  const gridOpacity = useSharedValue(0);
  const glowOpacity = useSharedValue(0);

  useEffect(() => {
    // Grid fades in first
    gridOpacity.value = withTiming(1, { duration: 600, easing: Easing.out(Easing.cubic) });
    // Data polygon grows from center
    progress.value = 0;
    progress.value = withDelay(300, withTiming(1, { duration: 1200, easing: Easing.out(Easing.cubic) }));
    // Glow pulse after data lands
    glowOpacity.value = withDelay(1400, withTiming(0.35, { duration: 600 }, () => {
      glowOpacity.value = withTiming(0.15, { duration: 800 });
    }));
  }, []);

  // Build the target data points string
  const targetPoints = RADAR_LABELS.map((item, i) => {
    const val = Math.min(attrs[item.key] ?? 60, 99);
    const scaled = (val / 99) * R;
    return polarToXY(i * 60, scaled);
  });

  // For the animated version, we animate from center to target
  const centerPoints = RADAR_LABELS.map((_, i) => polarToXY(i * 60, 0));

  const animatedDataProps = useAnimatedProps(() => {
    const t = progress.value;
    const pts = RADAR_LABELS.map((_, i) => {
      const cx = centerPoints[i].x;
      const cy = centerPoints[i].y;
      const tx = targetPoints[i].x;
      const ty = targetPoints[i].y;
      return `${cx + (tx - cx) * t},${cy + (ty - cy) * t}`;
    }).join(" ");
    return { points: pts };
  });

  // Glow polygon (larger, behind data polygon)
  const animatedGlowProps = useAnimatedProps(() => {
    const t = progress.value;
    const pts = RADAR_LABELS.map((_, i) => {
      const cx = centerPoints[i].x;
      const cy = centerPoints[i].y;
      const tx = targetPoints[i].x;
      const ty = targetPoints[i].y;
      // Slightly larger for glow effect
      const ex = cx + (tx - cx) * t * 1.08;
      const ey = cy + (ty - cy) * t * 1.08;
      return `${ex},${ey}`;
    }).join(" ");
    return { points: pts, fillOpacity: glowOpacity.value };
  });

  // Animated grid hexagons — each ring fades in with stagger
  const gridRingAnimations = [0.25, 0.5, 0.75, 1].map((_, i) => {
    const opacity = useSharedValue(0);
    useEffect(() => {
      opacity.value = withDelay(i * 120, withTiming(1, { duration: 400, easing: Easing.out(Easing.cubic) }));
    }, []);
    return opacity;
  });

  // Animated grid hex props
  const gridRingProps = gridRingAnimations.map((opacity) =>
    useAnimatedProps(() => ({
      strokeOpacity: opacity.value,
    }))
  );

  // Animated axis lines
  const axisAnimations = Array.from({ length: 6 }).map((_, i) => {
    const opacity = useSharedValue(0);
    useEffect(() => {
      opacity.value = withDelay(100 + i * 60, withTiming(1, { duration: 400 }));
    }, []);
    return opacity;
  });

  const axisProps = axisAnimations.map((opacity) =>
    useAnimatedProps(() => ({
      strokeOpacity: opacity.value,
    }))
  );

  // Vertex dots with staggered spring animation
  const dotAnimations = RADAR_LABELS.map((_, i) => {
    const scale = useSharedValue(0);
    useEffect(() => {
      scale.value = withDelay(1000 + i * 100, withSpring(1, { damping: 12 }));
    }, []);
    return scale;
  });

  const dotProps = dotAnimations.map((scale, i) =>
    useAnimatedProps(() => ({
      r: 4 * scale.value,
      opacity: scale.value * 0.9,
    }))
  );

  const labelPositions = RADAR_LABELS.map((_, i) => polarToXY(i * 60, R + 30));

  // Animated label containers
  const labelAnimations = RADAR_LABELS.map((_, i) => {
    const opacity = useSharedValue(0);
    const translateY = useSharedValue(8);
    useEffect(() => {
      opacity.value = withDelay(1100 + i * 80, withTiming(1, { duration: 400 }));
      translateY.value = withDelay(1100 + i * 80, withTiming(0, { duration: 400, easing: Easing.out(Easing.cubic) }));
    }, []);
    return { opacity, translateY };
  });

  return (
    <View style={{ alignItems: "center", paddingVertical: 10 }}>
      <View style={{ width: CHART_SIZE, height: CHART_SIZE }}>
        <Svg width={CHART_SIZE} height={CHART_SIZE}>
          {/* Animated grid hexagons — green tint */}
          {[0.25, 0.5, 0.75, 1].map((scale, i) => (
            <AnimatedPolygon
              key={`grid-${scale}`}
              points={hexPoints(R * scale)}
              fill="none"
              stroke={GREEN}
              strokeWidth={scale === 1 ? 1.5 : 0.8}
              animatedProps={gridRingProps[i]}
            />
          ))}
          {/* Animated axis lines — green tint */}
          {Array.from({ length: 6 }).map((_, i) => {
            const p = polarToXY(i * 60, R);
            return (
              <AnimatedLine
                key={`axis-${i}`}
                x1={CX}
                y1={CY}
                x2={p.x}
                y2={p.y}
                stroke={GREEN}
                strokeWidth={0.6}
                animatedProps={axisProps[i]}
              />
            );
          })}
          {/* Glow polygon behind data */}
          <AnimatedPolygon
            animatedProps={animatedGlowProps}
            fill={GREEN}
            stroke="none"
          />
          {/* Animated data polygon */}
          <AnimatedPolygon
            animatedProps={animatedDataProps}
            fill={GREEN}
            fillOpacity={0.2}
            stroke={GREEN}
            strokeWidth={2.5}
            strokeOpacity={0.9}
          />
          {/* Animated vertex dots */}
          {targetPoints.map((p, i) => (
            <AnimatedCircle
              key={`dot-${i}`}
              cx={p.x}
              cy={p.y}
              fill={GREEN}
              animatedProps={dotProps[i]}
            />
          ))}
        </Svg>

        {/* Animated labels with values */}
        {RADAR_LABELS.map((item, i) => {
          const pos = labelPositions[i];
          const animStyle = useAnimatedStyle(() => ({
            opacity: labelAnimations[i].opacity.value,
            transform: [{ translateY: labelAnimations[i].translateY.value }],
          }));
          return (
            <Animated.View
              key={item.key}
              style={[
                {
                  position: "absolute",
                  left: pos.x - 40,
                  top: pos.y - 12,
                  width: 80,
                  alignItems: "center",
                },
                animStyle,
              ]}
            >
              <Text
                style={{
                  color: GREEN,
                  fontSize: 9,
                  fontWeight: "700",
                  letterSpacing: 0.5,
                  textAlign: "center",
                }}
              >
                {item.label}
              </Text>
              <Text
                style={{
                  color: WHITE,
                  fontSize: 12,
                  fontWeight: "900",
                  textAlign: "center",
                }}
              >
                {Math.round(attrs[item.key])}
              </Text>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

// ── Attribute bar color ──────────────────────────────────────────────────────
function getBarColor(value: number): string {
  if (value >= 85) return GREEN;
  if (value >= 70) return "#4ade80";
  if (value >= 55) return "#a3e635";
  if (value >= 40) return "#facc15";
  return "#f87171";
}

// ── Animated bar ─────────────────────────────────────────────────────────────
function AnimatedBar({
  value,
  delay,
}: {
  value: number;
  delay: number;
}) {
  const width = useSharedValue(0);

  useEffect(() => {
    width.value = withDelay(
      delay,
      withTiming(value, { duration: 800, easing: Easing.out(Easing.cubic) })
    );
  }, [value]);

  const animStyle = useAnimatedStyle(() => ({
    width: `${width.value}%`,
  }));

  return (
    <View
      style={{
        height: 5,
        backgroundColor: BORDER,
        borderRadius: 3,
        overflow: "hidden",
      }}
    >
      <Animated.View
        style={[
          {
            height: 5,
            backgroundColor: getBarColor(value),
            borderRadius: 3,
          },
          animStyle,
        ]}
      />
    </View>
  );
}

// ── Animated OVR counter ──────────────────────────────────────────────────────
function AnimatedOVR({ from, to }: { from: number; to: number }) {
  const [display, setDisplay] = useState(from);

  useEffect(() => {
    const start = Date.now();
    const dur = 1200;
    const delay = 400;
    const interval = setInterval(() => {
      const elapsed = Date.now() - start - delay;
      if (elapsed < 0) return;
      const progress = Math.min(1, elapsed / dur);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (progress >= 1) clearInterval(interval);
    }, 30);
    return () => clearInterval(interval);
  }, []);

  return (
    <Text
      style={{
        color: WHITE,
        fontSize: 48,
        fontWeight: "900",
        fontStyle: "italic",
        lineHeight: 52,
      }}
    >
      {display}
    </Text>
  );
}

// ── Animated XP Progress Bar (for post-training) ─────────────────────────────
function AnimatedXPBar({ fromPercent, toPercent }: { fromPercent: number; toPercent: number }) {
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
    <View style={{ height: 10, backgroundColor: BORDER, borderRadius: 5, overflow: "hidden" }}>
      <Animated.View style={[{ height: 10, backgroundColor: GREEN, borderRadius: 5 }, animStyle]} />
    </View>
  );
}

// ── Rating change arrow ──────────────────────────────────────────────────────
function RatingArrow({ diff }: { diff: number }) {
  const scale = useSharedValue(0);

  useEffect(() => {
    scale.value = withDelay(1400, withSpring(1, { damping: 10 }));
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
      <Text style={{ color: isUp ? GREEN : "#ef4444", fontSize: 18, fontWeight: "900" }}>
        {isUp ? "▲" : "▼"}
      </Text>
      <Text style={{ color: isUp ? GREEN : "#ef4444", fontSize: 16, fontWeight: "800" }}>
        {isUp ? "+" : ""}{diff}
      </Text>
    </Animated.View>
  );
}

// ── Gain badge ──────────────────────────────────────────────────────────────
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

// ── Milestone / Level-Up Data ─────────────────────────────────────────────────
const MILESTONE_THRESHOLDS = [70, 80, 90, 99] as const;

const MILESTONE_QUOTES: Record<number, { title: string; quote: string; emoji: string }> = {
  70: {
    title: "PROFESSIONAL LEVEL",
    quote: "You've crossed into the pros. The grind is paying off — keep balling, the world's watching.",
    emoji: "🏟️",
  },
  80: {
    title: "ELITE STATUS",
    quote: "Top tier. You're in rare air now — only the dedicated make it this far. Don't stop.",
    emoji: "🔥",
  },
  90: {
    title: "WORLD CLASS",
    quote: "You're playing at the highest level on the planet. Legends are built here. Keep pushing the limits.",
    emoji: "👑",
  },
  99: {
    title: "THE GOAT",
    quote: "Maximum rating achieved. You've mastered every attribute. You are the greatest of all time.",
    emoji: "🐐",
  },
};

function getRegularLevelUpMessage(newOvr: number): string {
  if (newOvr < 50) return "You're building the foundation. Every session counts — keep showing up.";
  if (newOvr < 60) return "Solid progress. You're developing real skills on the pitch.";
  if (newOvr < 65) return "Getting sharper every day. Your consistency is starting to show.";
  if (newOvr < 70) return "You're knocking on the door of pro level. One more push.";
  if (newOvr < 75) return "The improvements are real. Trust the process and keep training.";
  if (newOvr < 80) return "You're in the grind zone. This is where most quit — you won't.";
  if (newOvr < 85) return "Elite territory. The margins are tighter but the gains are earned.";
  if (newOvr < 90) return "World class incoming. You're separating yourself from the pack.";
  if (newOvr < 95) return "Approaching legendary status. Every rep matters at this level.";
  return "Near perfection. The final stretch — make every session count.";
}

function getMilestoneForLevel(newOvr: number): (typeof MILESTONE_THRESHOLDS)[number] | null {
  for (const m of MILESTONE_THRESHOLDS) {
    if (newOvr === m) return m;
  }
  return null;
}

// ── Level-Up Celebration Screen ──────────────────────────────────────────────
const { width: SCREEN_W } = Dimensions.get("window");

function LevelUpScreen({
  prevOvr,
  newOvr,
  onContinue,
}: {
  prevOvr: number;
  newOvr: number;
  onContinue: () => void;
}) {
  const is67 = newOvr === 67;
  const milestone = getMilestoneForLevel(newOvr);
  const isMilestone = milestone !== null || is67;
  const milestoneData = milestone ? MILESTONE_QUOTES[milestone] : is67
    ? { title: "6 7", quote: "You know what it is. IYKYK.", emoji: "😈" }
    : null;

  // Animated OVR display counter
  const [displayOvr, setDisplayOvr] = useState(prevOvr);
  const [show67Flip, setShow67Flip] = useState(false);

  // 67 easter egg: alternating digit bounce
  const digit6Y = useSharedValue(0);
  const digit7Y = useSharedValue(0);

  useEffect(() => {
    const start = Date.now();
    const dur = 1500;
    const delay = 800;
    const interval = setInterval(() => {
      const elapsed = Date.now() - start - delay;
      if (elapsed < 0) return;
      const progress = Math.min(1, elapsed / dur);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayOvr(Math.round(prevOvr + (newOvr - prevOvr) * eased));
      if (progress >= 1) {
        clearInterval(interval);
        if (is67) {
          // Kick off the flip animation after count-up finishes
          setShow67Flip(true);
        }
      }
    }, 30);
    return () => clearInterval(interval);
  }, []);

  // Start the bouncing digits when show67Flip activates
  useEffect(() => {
    if (!show67Flip) return;
    const bounce = 18;
    const speed = 400;
    // 6 starts going UP, 7 starts going DOWN
    digit6Y.value = withRepeat(
      withSequence(
        withTiming(-bounce, { duration: speed, easing: Easing.inOut(Easing.ease) }),
        withTiming(bounce, { duration: speed, easing: Easing.inOut(Easing.ease) })
      ),
      -1
    );
    digit7Y.value = withRepeat(
      withSequence(
        withTiming(bounce, { duration: speed, easing: Easing.inOut(Easing.ease) }),
        withTiming(-bounce, { duration: speed, easing: Easing.inOut(Easing.ease) })
      ),
      -1
    );
  }, [show67Flip]);

  const digit6Style = useAnimatedStyle(() => ({
    transform: [{ translateY: digit6Y.value }],
  }));
  const digit7Style = useAnimatedStyle(() => ({
    transform: [{ translateY: digit7Y.value }],
  }));

  // Pulsing glow
  const glowScale = useSharedValue(1);
  useEffect(() => {
    glowScale.value = withDelay(
      2000,
      withRepeat(withSequence(withTiming(1.15, { duration: 1000 }), withTiming(1, { duration: 1000 })), -1)
    );
  }, []);
  const glowStyle = useAnimatedStyle(() => ({
    transform: [{ scale: glowScale.value }],
  }));

  // Stagger fade-ins
  const titleOpacity = useSharedValue(0);
  const quoteOpacity = useSharedValue(0);
  const btnOpacity = useSharedValue(0);

  useEffect(() => {
    titleOpacity.value = withDelay(300, withTiming(1, { duration: 600 }));
    quoteOpacity.value = withDelay(2400, withTiming(1, { duration: 800 }));
    btnOpacity.value = withDelay(3200, withTiming(1, { duration: 600 }));
  }, []);

  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: (1 - titleOpacity.value) * 20 }],
  }));
  const quoteStyle = useAnimatedStyle(() => ({
    opacity: quoteOpacity.value,
    transform: [{ translateY: (1 - quoteOpacity.value) * 15 }],
  }));
  const btnStyle = useAnimatedStyle(() => ({
    opacity: btnOpacity.value,
    transform: [{ translateY: (1 - btnOpacity.value) * 10 }],
  }));

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: BG,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 32,
      }}
    >
      {/* Background glow circle */}
      <Animated.View
        style={[
          {
            position: "absolute",
            width: SCREEN_W * 0.7,
            height: SCREEN_W * 0.7,
            borderRadius: SCREEN_W * 0.35,
            backgroundColor: isMilestone ? GREEN + "12" : GREEN + "08",
            borderWidth: 1,
            borderColor: GREEN + "20",
          },
          glowStyle,
        ]}
      />

      {/* Title */}
      <Animated.View style={[{ alignItems: "center", marginBottom: 20 }, titleStyle]}>
        <Text style={{ fontSize: isMilestone ? 56 : 44, marginBottom: 12 }}>
          {isMilestone ? milestoneData!.emoji : "⬆️"}
        </Text>
        <Text
          style={{
            color: GREEN,
            fontSize: 13,
            fontWeight: "800",
            letterSpacing: 3,
            textTransform: "uppercase",
            marginBottom: 6,
          }}
        >
          {isMilestone ? milestoneData!.title : "RATING INCREASED!"}
        </Text>
        {isMilestone && (
          <Text
            style={{
              color: WHITE,
              fontSize: 11,
              fontWeight: "600",
              letterSpacing: 1,
              opacity: 0.6,
            }}
          >
            MILESTONE UNLOCKED
          </Text>
        )}
      </Animated.View>

      {/* OVR Number */}
      <View style={{ alignItems: "center", marginBottom: 24 }}>
        {show67Flip ? (
          <View style={{ flexDirection: "row", alignItems: "center", overflow: "hidden", height: 110 }}>
            <Animated.Text
              style={[
                {
                  color: WHITE,
                  fontSize: 96,
                  fontWeight: "900",
                  fontStyle: "italic",
                  lineHeight: 100,
                  textShadowColor: GREEN + "80",
                  textShadowOffset: { width: 0, height: 0 },
                  textShadowRadius: 30,
                },
                digit6Style,
              ]}
            >
              6
            </Animated.Text>
            <Animated.Text
              style={[
                {
                  color: WHITE,
                  fontSize: 96,
                  fontWeight: "900",
                  fontStyle: "italic",
                  lineHeight: 100,
                  textShadowColor: GREEN + "80",
                  textShadowOffset: { width: 0, height: 0 },
                  textShadowRadius: 30,
                  marginLeft: 4,
                },
                digit7Style,
              ]}
            >
              7
            </Animated.Text>
          </View>
        ) : (
          <Text
            style={{
              color: WHITE,
              fontSize: isMilestone ? 96 : 80,
              fontWeight: "900",
              fontStyle: "italic",
              lineHeight: isMilestone ? 100 : 84,
              textShadowColor: GREEN + "60",
              textShadowOffset: { width: 0, height: 0 },
              textShadowRadius: isMilestone ? 30 : 15,
            }}
          >
            {displayOvr}
          </Text>
        )}

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            marginTop: 4,
          }}
        >
          <Text style={{ color: MUTED, fontSize: 14, fontWeight: "600" }}>
            PREV {prevOvr}
          </Text>
          <Text style={{ color: GREEN, fontSize: 16, fontWeight: "900" }}>→</Text>
          <Text style={{ color: GREEN, fontSize: 14, fontWeight: "800" }}>
            NEW {newOvr}
          </Text>
        </View>
      </View>

      {/* Tier badge */}
      <View
        style={{
          backgroundColor: isMilestone ? GREEN + "20" : "#0f2f0f",
          borderRadius: 12,
          paddingHorizontal: 20,
          paddingVertical: 8,
          borderWidth: 1,
          borderColor: isMilestone ? GREEN + "50" : GREEN + "25",
          marginBottom: 28,
        }}
      >
        <Text style={{ color: GREEN, fontSize: 12, fontWeight: "900", letterSpacing: 2 }}>
          {ratingTier(newOvr)}
        </Text>
      </View>

      {/* Quote / Message */}
      <Animated.View style={[{ marginBottom: 40, paddingHorizontal: 8 }, quoteStyle]}>
        <Text
          style={{
            color: WHITE,
            fontSize: isMilestone ? 16 : 14,
            lineHeight: isMilestone ? 24 : 21,
            textAlign: "center",
            fontWeight: isMilestone ? "600" : "400",
            fontStyle: isMilestone ? "italic" : "normal",
          }}
        >
          {isMilestone ? milestoneData!.quote : getRegularLevelUpMessage(newOvr)}
        </Text>
      </Animated.View>

      {/* Continue button */}
      <Animated.View style={[{ width: "100%" }, btnStyle]}>
        <Pressable
          onPress={onContinue}
          style={({ pressed }) => ({
            backgroundColor: pressed ? "#16a34a" : GREEN,
            borderRadius: 16,
            paddingVertical: 18,
            alignItems: "center",
            shadowColor: GREEN,
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.4,
            shadowRadius: 12,
            elevation: 8,
          })}
        >
          <Text style={{ color: "#000", fontWeight: "900", fontSize: 15, letterSpacing: 1.5 }}>
            {isMilestone ? "LET'S KEEP GOING" : "CONTINUE"}
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

export default function PerformanceDetail() {
  const insets = useSafeAreaInsets();
  const { player, sessions } = usePlayer();
  const { getUnlocked } = useArchetypes();
  const topArchetypeId = getUnlocked()[0];
  const topArchetype = topArchetypeId ? getArchetypeById(topArchetypeId) : null;
  const params = useLocalSearchParams<{
    prevOverall?: string;
    newOverall?: string;
    gains?: string;
    newFatigue?: string;
    fromTraining?: string;
  }>();

  const fromTraining = params.fromTraining === "true";
  const prevOverall = fromTraining ? parseInt(params.prevOverall ?? "0", 10) : 0;
  const paramNewOverall = fromTraining ? parseInt(params.newOverall ?? "0", 10) : 0;
  const trainingGains: Record<string, number> = fromTraining
    ? JSON.parse(params.gains ?? "{}")
    : {};
  const newFatigue = fromTraining ? parseInt(params.newFatigue ?? "0", 10) : 0;

  // Level-up detection: OVR crossed a whole number boundary
  const leveledUp = fromTraining && paramNewOverall > prevOverall;
  const [showLevelUp, setShowLevelUp] = useState(leveledUp);

  const attrs: Record<AttributeKey, number> = {
    pace: player.pace,
    shooting: player.shooting,
    passing: player.passing,
    dribbling: player.dribbling,
    defending: player.defending,
    physical: player.physical,
  };
  const overall = calculateOverallRating(attrs);
  const tier = ratingTier(overall);

  // Sorted by value descending
  const sortedAttrs = ATTRIBUTE_KEYS.map((key) => ({
    key,
    label: ATTRIBUTE_LABELS[key].toUpperCase(),
    value: attrs[key],
  })).sort((a, b) => b.value - a.value);

  // Calculate strongest / weakest
  const strongest = sortedAttrs[0];
  const weakest = sortedAttrs[sortedAttrs.length - 1];

  // Recent XP trend
  const recentGains = sessions.slice(0, 5).reduce((sum, s) => {
    return sum + Object.values(s.attributeGains).reduce((a, b) => a + b, 0);
  }, 0);
  const trend = recentGains > 0 ? "IMPROVING" : "STABLE";

  // Post-training XP calculations
  const diff = fromTraining ? paramNewOverall - prevOverall : 0;
  const totalGain = Object.values(trainingGains).reduce((a, b) => a + b, 0);
  const xpGained = Math.round(totalGain * 450);
  const XP_PER_LEVEL = 1200;
  const prevXPPercent = 70;
  const xpPercent = Math.min(100, prevXPPercent + Math.round((xpGained / XP_PER_LEVEL) * 100));
  const gainEntries = Object.entries(trainingGains).filter(([, v]) => v > 0);

  // Fade-in for training banner
  const bannerOpacity = useSharedValue(0);
  useEffect(() => {
    if (fromTraining && !showLevelUp) {
      bannerOpacity.value = withTiming(1, { duration: 500 });
    }
  }, [showLevelUp]);
  const bannerStyle = useAnimatedStyle(() => ({
    opacity: bannerOpacity.value,
    transform: [{ translateY: (1 - bannerOpacity.value) * 15 }],
  }));

  // ── Show Level-Up Celebration ────────────────────────────────────────────
  if (showLevelUp) {
    return (
      <LevelUpScreen
        prevOvr={prevOverall}
        newOvr={paramNewOverall}
        onContinue={() => {
          setShowLevelUp(false);
          // Trigger banner animation after dismissing level-up
          bannerOpacity.value = withTiming(1, { duration: 500 });
        }}
      />
    );
  }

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
            paddingBottom: 12,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Pressable
              onPress={() => {
                if (fromTraining) {
                  // Go all the way back to dashboard
                  router.replace("/(tabs)");
                } else {
                  router.back();
                }
              }}
              hitSlop={12}
            >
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
              {fromTraining ? "SESSION COMPLETE" : "PERFORMANCE"}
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
            <Text style={{ color: GREEN, fontSize: 11, fontWeight: "800" }}>
              OVR {overall}
            </Text>
          </View>
        </View>

        {/* ── Post-Training Progression Banner ─────────────────────────────── */}
        {fromTraining && (
          <Animated.View style={[{ paddingHorizontal: 16, marginBottom: 12 }, bannerStyle]}>
            <View
              style={{
                backgroundColor: CARD,
                borderRadius: 20,
                padding: 24,
                borderWidth: 1,
                borderColor: GREEN + "40",
                alignItems: "center",
              }}
            >
              <Text style={{ fontSize: 36, marginBottom: 8 }}>⚡</Text>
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

              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 }}>
                <AnimatedOVR from={prevOverall} to={paramNewOverall} />
                <RatingArrow diff={diff} />
              </View>

              {/* Animated XP Progress bar */}
              <View style={{ width: "100%" }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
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
                  <Text style={{ color: GREEN, fontSize: 12, fontWeight: "800" }}>
                    +{xpGained} XP
                  </Text>
                </View>
                <AnimatedXPBar fromPercent={prevXPPercent} toPercent={xpPercent} />
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
                  <Text style={{ color: MUTED, fontSize: 10, fontWeight: "600" }}>
                    LV. {prevOverall}
                  </Text>
                  <Text style={{ color: MUTED, fontSize: 10, fontWeight: "600" }}>
                    NEXT: LV. {prevOverall + 1}
                  </Text>
                </View>
              </View>

              {/* Attribute gain badges */}
              {gainEntries.length > 0 && (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
                  {gainEntries.map(([key, val]) => (
                    <GainBadge key={key} label={key.toUpperCase()} gain={val} />
                  ))}
                </View>
              )}

              {/* Recovery note */}
              {newFatigue > 30 && (
                <Text style={{ color: MUTED, fontSize: 11, marginTop: 12, textAlign: "center" }}>
                  💤 {getFatigueStatus(newFatigue).suggestionText}
                </Text>
              )}

              {/* Active archetype badge */}
              {topArchetype && (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    marginTop: 14,
                    backgroundColor: GREEN + "15",
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: GREEN + "30",
                  }}
                >
                  <Text style={{ fontSize: 14 }}>{topArchetype.icon}</Text>
                  <Text style={{ color: GREEN, fontSize: 10, fontWeight: "800", letterSpacing: 1 }}>
                    {topArchetype.name.toUpperCase()}
                  </Text>
                </View>
              )}
            </View>
          </Animated.View>
        )}

        {/* Rating card */}
        <View style={{ paddingHorizontal: 16, marginBottom: 4 }}>
          <View
            style={{
              backgroundColor: CARD,
              borderRadius: 20,
              padding: 20,
              borderWidth: 1,
              borderColor: BORDER,
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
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
                  marginBottom: 4,
                }}
              >
                Overall Rating
              </Text>
              <Text
                style={{
                  color: WHITE,
                  fontSize: 48,
                  fontWeight: "900",
                  fontStyle: "italic",
                  lineHeight: 52,
                }}
              >
                {overall}
              </Text>
              <Text
                style={{
                  color: GREEN,
                  fontSize: 12,
                  fontWeight: "700",
                  marginTop: 4,
                }}
              >
                {tier}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <View
                style={{
                  backgroundColor: trend === "IMPROVING" ? "#0f2f0f" : "#1a1a1a",
                  borderRadius: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  marginBottom: 8,
                }}
              >
                <Text
                  style={{
                    color: trend === "IMPROVING" ? GREEN : DIM,
                    fontSize: 10,
                    fontWeight: "800",
                    letterSpacing: 1,
                  }}
                >
                  {trend === "IMPROVING" ? "▲" : "━"} {trend}
                </Text>
              </View>
              <Text style={{ color: MUTED, fontSize: 10 }}>
                Best: {strongest.label}
              </Text>
              <Text style={{ color: MUTED, fontSize: 10 }}>
                Weakest: {weakest.label}
              </Text>
            </View>
          </View>
        </View>

        {/* Animated Radar Chart */}
        <View style={{ paddingHorizontal: 16, marginTop: 8 }}>
          <View
            style={{
              backgroundColor: CARD,
              borderRadius: 20,
              padding: 16,
              borderWidth: 1,
              borderColor: BORDER,
            }}
          >
            <Text
              style={{
                color: WHITE,
                fontSize: 14,
                fontWeight: "900",
                fontStyle: "italic",
                marginBottom: 4,
              }}
            >
              PERFORMANCE MATRIX
            </Text>
            <AnimatedRadarChart attrs={attrs} />
          </View>
        </View>

        {/* Attribute bars */}
        <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
          <View
            style={{
              backgroundColor: CARD,
              borderRadius: 20,
              padding: 18,
              borderWidth: 1,
              borderColor: BORDER,
            }}
          >
            <Text
              style={{
                color: WHITE,
                fontSize: 14,
                fontWeight: "900",
                fontStyle: "italic",
                marginBottom: 16,
              }}
            >
              DETAILED BREAKDOWN
            </Text>
            <View style={{ gap: 12 }}>
              {sortedAttrs.map(({ key, label, value }, i) => (
                <View key={key}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 4,
                    }}
                  >
                    <Text
                      style={{
                        color: MUTED,
                        fontSize: 11,
                        fontWeight: "700",
                        letterSpacing: 1.5,
                      }}
                    >
                      {label}
                    </Text>
                    <Text
                      style={{
                        color: WHITE,
                        fontSize: 18,
                        fontWeight: "900",
                        fontStyle: "italic",
                      }}
                    >
                      {Math.round(value)}
                    </Text>
                  </View>
                  <AnimatedBar value={value} delay={200 + i * 120} />
                </View>
              ))}
            </View>
          </View>
        </View>

        {/* Back to Dashboard button when from training */}
        {fromTraining && (
          <View style={{ paddingHorizontal: 16, marginTop: 20 }}>
            <Pressable
              onPress={() => router.replace("/(tabs)")}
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
          </View>
        )}
      </ScrollView>
    </View>
  );
}
