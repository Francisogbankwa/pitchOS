import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Animated,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Audio } from "expo-av";
import * as Speech from "expo-speech";
import { playCoachVoice, stopCoachVoice, isVoiceEnabled } from "@/lib/voice";
import { usePlayer } from "@/hooks/usePlayer";
import { useArchetypes } from "@/hooks/useArchetypes";
import { getArchetypeById } from "@/constants/archetypes";
import {
  ATTRIBUTE_LABELS,
  ATTRIBUTE_KEYS,
  POSITIONS,
  EXPERIENCE_LEVELS,
  type AttributeKey,
} from "@/constants/attributes";
import { DRILL_LIBRARY, getRecommendedDrills, type DrillV2 } from "@/constants/drills";
import { composeSession, type ComposedSession } from "@/utils/session-composer";
import DrillCard from "@/components/DrillCard";
import PaywallGate from "@/components/PaywallGate";
import { usePremium } from "@/hooks/usePremium";
import { getRoleModelsForPosition } from "@/constants/role-models";
import { calculateOverallRating, ratingTier } from "@/utils/rating";
import { getFatigueStatus, hoursUntilRecovery } from "@/utils/fatigue";
import AsyncStorage from "@react-native-async-storage/async-storage";
import OpenAI from "openai";

// ── Daily session cache helpers ──────────────────────────────────────────────
const SESSION_CACHE_KEY = "pitchos_daily_session";

function getTodayDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function getHoursUntilMidnight(): number {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  return Math.max(0, Math.ceil((midnight.getTime() - now.getTime()) / (1000 * 60 * 60)));
}

function getMinutesUntilMidnight(): number {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  return Math.max(0, Math.ceil((midnight.getTime() - now.getTime()) / (1000 * 60)));
}

async function getCachedSession(): Promise<{ dateKey: string; session: ComposedSession } | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function setCachedSession(session: ComposedSession): Promise<void> {
  try {
    await AsyncStorage.setItem(
      SESSION_CACHE_KEY,
      JSON.stringify({ dateKey: getTodayDateKey(), session })
    );
  } catch {}
}

// ── Theme ────────────────────────────────────────────────────────────────────
const BG = "#0a1a0a";
const CARD = "#141e14";
const GREEN = "#22c55e";
const MUTED = "#5a7a5a";
const WHITE = "#ffffff";
const BORDER = "#1e321e";
const INPUT_BG = "#0f1a0f";
const DARK_GREEN = "#0f2f0f";
const GLOW = "#22c55e30";

// ── Types ────────────────────────────────────────────────────────────────────
type InsightData = {
  coachInsight: { text: string; severity: "fresh" | "moderate" | "critical" };
  focusTomorrow: string;
  recoveryAdvice: string;
  playerToWatch: { name: string; reason: string } | null;
  motivation: string;
};

// ── OpenAI client ────────────────────────────────────────────────────────────
const openai = new OpenAI({
  apiKey: process.env.EXPO_PUBLIC_OPENAI_API_KEY,
});

// ── Build context string for AI ──────────────────────────────────────────────
function buildPlayerContext(
  player: {
    name: string;
    primaryPosition: string;
    secondaryPositions: string[];
    preferredFoot: string;
    experienceLevel: string;
    heightCm: number;
    weightKg: number;
    fatigue: number;
    totalSessions: number;
    totalMinutes: number;
    lastTrainedAt: number | null;
  },
  attrs: Record<AttributeKey, number>,
  overall: number,
  sessions: { sessionType: string; intensity: string; durationMinutes: number; timestamp: number }[],
  matches: { rating: number; goals: number; assists: number; minutes: number; timestamp: number; position?: string }[],
  activeTeamName: string | null,
  unlockedArchetypes?: string[]
): string {
  const tier = ratingTier(overall);
  const { label: fatigueLabel } = getFatigueStatus(player.fatigue);
  const posLabel = POSITIONS.find((p) => p.id === player.primaryPosition)?.label ?? player.primaryPosition;
  const expLabel = EXPERIENCE_LEVELS.find((l) => l.id === player.experienceLevel)?.label ?? player.experienceLevel;

  const sorted = (Object.entries(attrs) as [AttributeKey, number][]).sort((a, b) => b[1] - a[1]);
  const top2 = sorted.slice(0, 2).map(([k, v]) => `${ATTRIBUTE_LABELS[k]} (${Math.round(v)})`).join(", ");
  const bottom2 = sorted.slice(-2).map(([k, v]) => `${ATTRIBUTE_LABELS[k]} (${Math.round(v)})`).join(", ");

  const recentSessions = sessions.slice(-5).reverse();
  const sessionSummary = recentSessions.length > 0
    ? recentSessions.map((s) => {
        const dayAgo = Math.round((Date.now() - s.timestamp) / (1000 * 60 * 60 * 24));
        return `${s.sessionType} (${s.intensity}, ${s.durationMinutes}min) — ${dayAgo === 0 ? "today" : dayAgo === 1 ? "yesterday" : `${dayAgo}d ago`}`;
      }).join("; ")
    : "No sessions yet.";

  const recentMatches = matches.slice(-5).reverse();
  const matchSummary = recentMatches.length > 0
    ? recentMatches.map((m) => {
        const dayAgo = Math.round((Date.now() - m.timestamp) / (1000 * 60 * 60 * 24));
        return `Rating ${m.rating}/10, ${m.goals}G ${m.assists}A (${m.minutes}min) — ${dayAgo === 0 ? "today" : `${dayAgo}d ago`}`;
      }).join("; ")
    : "No matches yet.";

  const daysSinceTrain = player.lastTrainedAt
    ? Math.round((Date.now() - player.lastTrainedAt) / (1000 * 60 * 60 * 24))
    : null;

  const recoveryHrs = hoursUntilRecovery(player.fatigue);

  const archetypeLine = unlockedArchetypes && unlockedArchetypes.length > 0
    ? `\nUnlocked archetypes: ${unlockedArchetypes.join(", ")}`
    : "";

  return `Player: ${player.name} | ${posLabel} | ${expLabel} | OVR ${overall} (${tier})
Fatigue: ${player.fatigue}% (${fatigueLabel})${recoveryHrs > 0 ? ` — ~${recoveryHrs}h to optimal` : ""} | Sessions: ${player.totalSessions} | Last trained: ${daysSinceTrain !== null ? (daysSinceTrain === 0 ? "today" : `${daysSinceTrain}d ago`) : "never"}
Strongest: ${top2} | Weakest: ${bottom2}
Team: ${activeTeamName ?? "No team"}${archetypeLine}
Recent training: ${sessionSummary}
Recent matches: ${matchSummary}`;
}

// ── Generate local fallback insights ─────────────────────────────────────────
function generateLocalInsights(
  player: { name: string; fatigue: number; totalSessions: number; primaryPosition: string },
  attrs: Record<AttributeKey, number>,
): InsightData {
  const fatigue = getFatigueStatus(player.fatigue);
  const sorted = (Object.entries(attrs) as [AttributeKey, number][]).sort((a, b) => b[1] - a[1]);
  const weakest = sorted[sorted.length - 1];
  const strongest = sorted[0];

  const severity: InsightData["coachInsight"]["severity"] =
    fatigue.label === "HIGH" ? "critical" : fatigue.label === "MODERATE" ? "moderate" : "fresh";

  // Get a player role model to suggest
  const roleModels = getRoleModelsForPosition(player.primaryPosition, weakest[0]);
  const roleModel = roleModels[0] ?? null;

  return {
    coachInsight: {
      text: fatigue.label === "HIGH"
        ? `Your load is high at ${Math.round(player.fatigue)}%. Log rest or light recovery to bring it down before your next session.`
        : fatigue.label === "MODERATE"
          ? `Moderate load detected. Your ${ATTRIBUTE_LABELS[strongest[0]]} is carrying your performance at ${Math.round(strongest[1])}.`
          : `You're fresh and ready. ${ATTRIBUTE_LABELS[strongest[0]]} is your standout attribute at ${Math.round(strongest[1])}.`,
      severity,
    },
    focusTomorrow: fatigue.label === "HIGH"
      ? `Active recovery only. Log a Rest Day or Light Recovery to reduce fatigue. Watch film instead of training.`
      : `${ATTRIBUTE_LABELS[weakest[0]]} development. Target specific drills at ${fatigue.label === "MODERATE" ? "moderate" : "high"} intensity to close the gap.`,
    recoveryAdvice: fatigue.label === "HIGH"
      ? `Rest is training. Log recovery actions in the Fatigue card on your dashboard to reduce your ${Math.round(player.fatigue)}% load.`
      : fatigue.suggestionText,
    playerToWatch: roleModel
      ? { name: roleModel.name, reason: `Study ${roleModel.watchFor}. (${roleModel.club})` }
      : null,
    motivation: player.totalSessions === 0
      ? `Welcome, ${player.name}. Log your first session and let's build something.`
      : `${player.totalSessions} sessions logged. Keep the momentum, ${player.name}.`,
  };
}

// ── Component ────────────────────────────────────────────────────────────────
export default function CoachScreen() {
  const insets = useSafeAreaInsets();
  const { player, sessions, matches, teams, activeTeamId } = usePlayer();
  const { getUnlocked } = useArchetypes();
  const { isPremium, isDrillFree, triggerPaywall } = usePremium();
  const unlockedArchetypeNames = getUnlocked().map((id) => getArchetypeById(id)?.name).filter(Boolean) as string[];

  // ── State ──────────────────────────────────────────────────────────────────
  const [insights, setInsights] = useState<InsightData | null>(null);
  const [drills, setDrills] = useState<DrillV2[]>([]);
  const [todaySession, setTodaySession] = useState<ComposedSession | null>(null);
  const [refreshCountdown, setRefreshCountdown] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [customAnswer, setCustomAnswer] = useState<string | null>(null);
  const [customLoading, setCustomLoading] = useState(false);
  const [input, setInput] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const attrs: Record<AttributeKey, number> = {
    pace: player.pace,
    shooting: player.shooting,
    passing: player.passing,
    dribbling: player.dribbling,
    defending: player.defending,
    physical: player.physical,
  };
  const overall = calculateOverallRating(attrs);
  const activeTeamName = teams.find((t) => t.id === activeTeamId)?.name ?? null;

  // ── Pulse animation for "analyzing" state ──────────────────────────────────
  useEffect(() => {
    if (loading) {
      const anim = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 0.4, duration: 800, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
        ])
      );
      anim.start();
      return () => anim.stop();
    }
  }, [loading]);

  // ── Generate insights via AI ───────────────────────────────────────────────
  const generateInsights = useCallback(async () => {
    const context = buildPlayerContext(player, attrs, overall, sessions, matches, activeTeamName, unlockedArchetypeNames);

    try {
      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `You are coachOS, an elite AI football coach. Analyze the player data and respond ONLY with valid JSON in this exact format:
{
  "coachInsight": { "text": "1-2 sentence performance insight about their current state and fatigue", "severity": "fresh|moderate|critical" },
  "focusTomorrow": "1-2 sentence specific training focus with concrete targets. If fatigue is high, recommend recovery actions instead.",
  "recoveryAdvice": "1 sentence recovery advice. If fatigue is high, tell them to log recovery actions (Rest Day, Light Recovery, Good Sleep, Hydration) on their dashboard.",
  "playerToWatch": { "name": "A real professional footballer to study", "reason": "What specifically to watch in their game and why it helps this player" },
  "motivation": "1 short motivational sentence addressing the player by name"
}

Rules:
- severity: "critical" if fatigue >70%, "moderate" if >40%, "fresh" if ≤40%
- If fatigue is HIGH: emphasize they MUST recover before training. Tell them to log Rest Day or Good Sleep on their dashboard to reduce fatigue.
- If fatigue is MODERATE: suggest light technical work only, warn against high intensity.
- If fatigue is FRESH: push them to train hard and improve their weakest attribute.
- playerToWatch: pick a real world-class player who plays the same position and excels at an attribute the player needs to improve. Be specific about what to watch.
- Reference actual player data (attributes, session history, fatigue percentage)
- No markdown, no asterisks, no bullet points
- Sound like a real coach, not an AI
- Keep each field SHORT (max 2 sentences)`,
          },
          { role: "user", content: context },
        ],
        max_tokens: 300,
        temperature: 0.7,
      });

      const text = response.choices[0]?.message?.content?.trim();
      if (text) {
        const parsed = JSON.parse(text) as InsightData;
        return parsed;
      }
      throw new Error("Empty response");
    } catch (err) {
      console.warn("coachOS insight generation error:", err);
      return generateLocalInsights(player, attrs);
    }
  }, [player, attrs, overall, sessions, matches, activeTeamName]);

  // ── Load insights + daily session on mount ─────────────────────────────────
  useEffect(() => {
    (async () => {
      setLoading(true);

      // Load or generate today's session
      const cached = await getCachedSession();
      const todayKey = getTodayDateKey();
      let sessionForToday: ComposedSession;

      if (cached && cached.dateKey === todayKey) {
        // Use cached session for today
        sessionForToday = cached.session;
      } else {
        // Generate fresh session for today
        const recentTypes = sessions.slice(0, 3).map((s) => s.sessionType);
        sessionForToday = composeSession(player.primaryPosition, attrs, player.fatigue, recentTypes, "intermediate", DRILL_LIBRARY);
        await setCachedSession(sessionForToday);
      }
      setTodaySession(sessionForToday);

      const [insightData] = await Promise.all([
        generateInsights(),
        new Promise((r) => setTimeout(r, 1200)), // min 1.2s for "analyzing" feel
      ]);
      setInsights(insightData);
      setDrills(getRecommendedDrills(player.primaryPosition, attrs, player.fatigue, 3));
      setLoading(false);
    })();
  }, []);

  // ── Refresh (AI insights + drills only — daily session stays cached) ──────
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    const insightData = await generateInsights();
    setInsights(insightData);
    setDrills(getRecommendedDrills(player.primaryPosition, attrs, player.fatigue, 3));
    setRefreshing(false);
    setCustomAnswer(null);
  }, [generateInsights, player.primaryPosition, attrs, player.fatigue]);

  // ── Countdown timer: refreshes every minute ────────────────────────────────
  useEffect(() => {
    function updateCountdown() {
      const hrs = getHoursUntilMidnight();
      const mins = getMinutesUntilMidnight();
      if (hrs > 1) {
        setRefreshCountdown(`New session in ${hrs}h`);
      } else if (mins > 0) {
        setRefreshCountdown(`New session in ${mins}m`);
      } else {
        setRefreshCountdown("New session available!");
      }
    }
    updateCountdown();
    const id = setInterval(updateCountdown, 60_000);
    return () => clearInterval(id);
  }, []);

  // ── Ask coach a question ───────────────────────────────────────────────────
  const askCoach = useCallback(async (question: string) => {
    setCustomLoading(true);
    setCustomAnswer(null);
    const context = buildPlayerContext(player, attrs, overall, sessions, matches, activeTeamName, unlockedArchetypeNames);

    try {
      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: `You are coachOS, an elite AI football coach built into PitchOS. Respond in 2-3 short sentences max. No markdown. No bullet points. No asterisks. No numbered lists. Direct coaching advice. Sound like a real coach. Reference the player's actual data when relevant.`,
          },
          { role: "user", content: `Player context: ${context}\n\nQuestion: ${question}` },
        ],
        max_tokens: 150,
        temperature: 0.8,
      });

      const reply = response.choices[0]?.message?.content?.trim() ?? "Stay focused. We'll work on this.";
      setCustomAnswer(reply);
    } catch {
      setCustomAnswer("Connection issue. Stay focused on your training plan and keep pushing.");
    }
    setCustomLoading(false);
  }, [player, attrs, overall, sessions, matches, activeTeamName]);

  // ── Voice: Speak full briefing ─────────────────────────────────────────────
  const speakBriefing = useCallback(() => {
    if (!insights) return;

    if (isSpeaking) {
      stopCoachVoice();
      Speech.stop();
      setIsSpeaking(false);
      return;
    }

    const parts = [
      insights.coachInsight.text,
      `Focus tomorrow: ${insights.focusTomorrow}`,
      `Recovery: ${insights.recoveryAdvice}`,
    ];
    if (insights.playerToWatch) {
      parts.push(`Player to watch: ${insights.playerToWatch.name}. ${insights.playerToWatch.reason}`);
    }
    parts.push(insights.motivation);
    const fullText = parts.join(". ");

    setIsSpeaking(true);
    const onFinish = () => setIsSpeaking(false);

    if (isVoiceEnabled()) {
      playCoachVoice(fullText, "briefing-" + Date.now(), undefined, onFinish);
    } else {
      Speech.speak(fullText, {
        language: "en",
        rate: 1.0,
        onDone: onFinish,
        onStopped: onFinish,
      });
    }
  }, [insights, isSpeaking]);

  // ── Voice: Recording ───────────────────────────────────────────────────────
  const startRecording = useCallback(async () => {
    try {
      const { granted } = await Audio.requestPermissionsAsync();
      if (!granted) {
        Alert.alert("Mic Access", "PitchOS needs microphone access for voice input.");
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      recordingRef.current = recording;
      setIsRecording(true);
    } catch (err) {
      console.warn("Recording start error:", err);
    }
  }, []);

  const stopRecording = useCallback(async () => {
    if (!recordingRef.current) return;
    setIsRecording(false);
    try {
      await recordingRef.current.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
      const uri = recordingRef.current.getURI();
      recordingRef.current = null;
      if (uri) transcribeAudio(uri);
    } catch (err) {
      console.warn("Recording stop error:", err);
      recordingRef.current = null;
    }
  }, []);

  const transcribeAudio = useCallback(async (uri: string) => {
    setCustomLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", { uri, type: "audio/m4a", name: "recording.m4a" } as any);
      formData.append("model", "whisper-1");

      const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.EXPO_PUBLIC_OPENAI_API_KEY}` },
        body: formData,
      });
      const data = await res.json();
      if (data.text?.trim()) {
        await askCoach(data.text.trim());
      } else {
        setCustomLoading(false);
      }
    } catch {
      setCustomLoading(false);
    }
  }, [askCoach]);

  // Cleanup
  useEffect(() => {
    return () => {
      stopCoachVoice();
      Speech.stop();
      if (recordingRef.current) recordingRef.current.stopAndUnloadAsync().catch(() => {});
    };
  }, []);

  // ── Severity badge ─────────────────────────────────────────────────────────
  const severityConfig = {
    fresh: { label: "OPTIMAL", color: "#22c55e", bg: "#22c55e18" },
    moderate: { label: "MONITOR", color: "#f59e0b", bg: "#f59e0b18" },
    critical: { label: "CRITICAL LOAD", color: "#ef4444", bg: "#ef444418" },
  };

  // ── Quick action topics ────────────────────────────────────────────────────
  const quickActions = [
    { label: "Training Plan", emoji: "📋", prompt: "Give me a specific training plan for today based on my current condition and weaknesses." },
    { label: "Recovery", emoji: "🛌", prompt: "My fatigue is at " + Math.round(player.fatigue) + "%. What recovery actions should I take today? How can I reduce my fatigue level so I can train harder? Be specific." },
    { label: "Improve Pace", emoji: "⚡", prompt: "How can I improve my pace attribute specifically? Give me actionable steps." },
    { label: "Match Prep", emoji: "⚽", prompt: "Help me prepare for my next match. What should I focus on tactically?" },
    { label: "Who to Study", emoji: "👀", prompt: "Which professional footballer should I study to improve my game? I play " + player.primaryPosition + ". Tell me exactly what to watch in their game." },
    { label: "Motivation", emoji: "🔥", prompt: "Motivate me. I need a push to train today." },
  ];

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: BG }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={GREEN} />
        }
      >
        {/* ── Header ──────────────────────────────────────────────────────── */}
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
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Pressable onPress={() => router.back()} hitSlop={12}>
              <Text style={{ color: WHITE, fontSize: 22 }}>‹</Text>
            </Pressable>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: DARK_GREEN,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 2,
                borderColor: GREEN,
              }}
            >
              <Text style={{ fontSize: 20 }}>🧠</Text>
            </View>
            <View>
              <Text style={{ color: WHITE, fontSize: 18, fontWeight: "900", fontStyle: "italic" }}>
                coachOS
              </Text>
              <Animated.Text
                style={{
                  color: GREEN,
                  fontSize: 10,
                  fontWeight: "600",
                  letterSpacing: 0.5,
                  textTransform: "uppercase",
                  opacity: loading ? pulseAnim : 1,
                }}
              >
                {loading ? "▸ Analyzing Performance" : "▸ System Active"}
              </Animated.Text>
            </View>
          </View>
        </View>

        {/* ── Loading State ───────────────────────────────────────────────── */}
        {loading && (
          <View style={{ paddingHorizontal: 20, paddingTop: 40, alignItems: "center", gap: 16 }}>
            <ActivityIndicator size="large" color={GREEN} />
            <Text style={{ color: MUTED, fontSize: 13, letterSpacing: 1, textTransform: "uppercase" }}>
              Processing player data...
            </Text>
          </View>
        )}

        {/* ── Insights Section ────────────────────────────────────────────── */}
        {!loading && insights && (
          <>
            {/* Section Header */}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                paddingHorizontal: 20,
                marginBottom: 16,
              }}
            >
              <Text style={{ color: WHITE, fontSize: 16, fontWeight: "800", letterSpacing: 1 }}>
                DAILY INSIGHTS
              </Text>
              <View
                style={{
                  backgroundColor: CARD,
                  borderRadius: 10,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderWidth: 1,
                  borderColor: BORDER,
                }}
              >
                <Text style={{ color: MUTED, fontSize: 9, fontWeight: "700", letterSpacing: 0.5 }}>
                  SYSTEM V.4.2
                </Text>
              </View>
            </View>

            {/* Coach Insight Card */}
            <View style={{ paddingHorizontal: 20, marginBottom: 12 }}>
              <View
                style={{
                  backgroundColor: CARD,
                  borderRadius: 16,
                  padding: 18,
                  borderWidth: 1,
                  borderColor: BORDER,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={{ fontSize: 16 }}>🧠</Text>
                    <Text style={{ color: WHITE, fontSize: 11, fontWeight: "800", letterSpacing: 1.2 }}>
                      COACH INSIGHT
                    </Text>
                  </View>
                  {(() => {
                    const sev = severityConfig[insights.coachInsight.severity];
                    return (
                      <View style={{ backgroundColor: sev.bg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
                        <Text style={{ color: sev.color, fontSize: 9, fontWeight: "800", letterSpacing: 0.5 }}>
                          {sev.label}
                        </Text>
                      </View>
                    );
                  })()}
                </View>
                <Text style={{ color: WHITE, fontSize: 15, lineHeight: 22, fontStyle: "italic" }}>
                  "{insights.coachInsight.text}"
                </Text>
              </View>
            </View>

            {/* Focus Tomorrow Card */}
            <View style={{ paddingHorizontal: 20, marginBottom: 12 }}>
              <View
                style={{
                  backgroundColor: CARD,
                  borderRadius: 16,
                  padding: 18,
                  borderWidth: 1,
                  borderColor: BORDER,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <Text style={{ fontSize: 16 }}>⚡</Text>
                  <Text style={{ color: "#f59e0b", fontSize: 11, fontWeight: "800", letterSpacing: 1.2 }}>
                    FOCUS TOMORROW
                  </Text>
                </View>
                <Text style={{ color: "#d4d4d4", fontSize: 14, lineHeight: 20 }}>
                  {insights.focusTomorrow}
                </Text>
              </View>
            </View>

            {/* Recovery Advice Card */}
            <View style={{ paddingHorizontal: 20, marginBottom: 24 }}>
              <View
                style={{
                  backgroundColor: CARD,
                  borderRadius: 16,
                  padding: 18,
                  borderWidth: 1,
                  borderColor: BORDER,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <Text style={{ fontSize: 16 }}>🛌</Text>
                  <Text style={{ color: "#8b5cf6", fontSize: 11, fontWeight: "800", letterSpacing: 1.2 }}>
                    RECOVERY ADVICE
                  </Text>
                </View>
                <Text style={{ color: "#d4d4d4", fontSize: 14, lineHeight: 20 }}>
                  {insights.recoveryAdvice}
                </Text>
              </View>
            </View>

            {/* Player to Watch Card */}
            {insights.playerToWatch && (
              <View style={{ paddingHorizontal: 20, marginBottom: 24 }}>
                <View
                  style={{
                    backgroundColor: CARD,
                    borderRadius: 16,
                    padding: 18,
                    borderWidth: 1,
                    borderColor: BORDER,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
                    <Text style={{ fontSize: 16 }}>👀</Text>
                    <Text style={{ color: "#f59e0b", fontSize: 11, fontWeight: "800", letterSpacing: 1.2 }}>
                      PLAYER TO WATCH
                    </Text>
                  </View>
                  <Text style={{ color: WHITE, fontSize: 16, fontWeight: "800", marginBottom: 4 }}>
                    {insights.playerToWatch.name}
                  </Text>
                  <Text style={{ color: "#d4d4d4", fontSize: 13, lineHeight: 19 }}>
                    {insights.playerToWatch.reason}
                  </Text>
                </View>
              </View>
            )}

            {/* ── Today's Session Card ──────────────────────────────────── */}
            {todaySession && (
              <View style={{ paddingHorizontal: 20, marginBottom: 24 }}>
                <Text style={{ color: WHITE, fontSize: 16, fontWeight: "800", letterSpacing: 1, marginBottom: 14 }}>
                  TODAY'S SESSION {!isPremium && <Text style={{ color: "#f59e0b", fontSize: 10 }}>PRO</Text>}
                </Text>
                <PaywallGate placement="coach_pro_unlock" label="Unlock Daily Sessions">
                <View
                  style={{
                    backgroundColor: CARD,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: GREEN + "40",
                    overflow: "hidden",
                  }}
                >
                  {/* Session header */}
                  <View style={{ padding: 16, borderBottomWidth: 1, borderBottomColor: BORDER }}>
                    <Text style={{ color: WHITE, fontSize: 18, fontWeight: "900", letterSpacing: 0.5, marginBottom: 8 }}>
                      {todaySession.title.toUpperCase()}
                    </Text>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <View style={{ backgroundColor: GREEN + "20", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                        <Text style={{ color: GREEN, fontSize: 10, fontWeight: "800" }}>
                          {todaySession.drills.length} DRILLS
                        </Text>
                      </View>
                      <View style={{ backgroundColor: GREEN + "20", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                        <Text style={{ color: GREEN, fontSize: 10, fontWeight: "800" }}>
                          {todaySession.estimatedMinutes} MIN
                        </Text>
                      </View>
                      <View style={{ backgroundColor: GREEN + "20", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                        <Text style={{ color: GREEN, fontSize: 10, fontWeight: "800" }}>
                          {todaySession.intensity.toUpperCase()}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Drill list */}
                  <View style={{ padding: 12 }}>
                    {todaySession.drills.map((slot, i) => {
                      const phaseColors = { warmup: "#f59e0b", main: "#22c55e", cooldown: "#3b82f6" };
                      return (
                        <View
                          key={slot.drill.id + i}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            paddingVertical: 8,
                            borderBottomWidth: i < todaySession.drills.length - 1 ? 1 : 0,
                            borderBottomColor: BORDER,
                          }}
                        >
                          <View
                            style={{
                              backgroundColor: phaseColors[slot.phase] + "20",
                              paddingHorizontal: 6,
                              paddingVertical: 2,
                              borderRadius: 4,
                              marginRight: 10,
                              width: 62,
                              alignItems: "center",
                            }}
                          >
                            <Text style={{ color: phaseColors[slot.phase], fontSize: 8, fontWeight: "800" }}>
                              {slot.phase.toUpperCase()}
                            </Text>
                          </View>
                          <Text style={{ color: WHITE, fontSize: 13, fontWeight: "600", flex: 1 }} numberOfLines={1}>
                            {slot.drill.name}
                          </Text>
                          <Text style={{ color: MUTED, fontSize: 11, fontWeight: "700" }}>
                            {slot.drill.durationMinutes}m
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  {/* Start session button */}
                  <Pressable
                    onPress={() =>
                      router.push({
                        pathname: "/session" as any,
                        params: { sessionData: JSON.stringify(todaySession) },
                      })
                    }
                    style={({ pressed }) => ({
                      backgroundColor: pressed ? "#1a8a4a" : GREEN,
                      margin: 12,
                      marginTop: 0,
                      paddingVertical: 14,
                      borderRadius: 12,
                      alignItems: "center",
                    })}
                  >
                    <Text style={{ color: "#0a1a0a", fontSize: 14, fontWeight: "900", letterSpacing: 1 }}>
                      START SESSION
                    </Text>
                  </Pressable>

                  {/* Refresh countdown */}
                  {refreshCountdown ? (
                    <View style={{ alignItems: "center", paddingBottom: 12 }}>
                      <Text style={{ color: MUTED, fontSize: 11, fontWeight: "600", letterSpacing: 0.5 }}>
                        ⏳ {refreshCountdown}
                      </Text>
                    </View>
                  ) : null}
                </View>
                </PaywallGate>
              </View>
            )}

            {/* ── Recommended Drills Section ──────────────────────────────── */}
            <View style={{ paddingHorizontal: 20, marginBottom: 14 }}>
              <Text style={{ color: WHITE, fontSize: 16, fontWeight: "800", letterSpacing: 1 }}>
                RECOMMENDED DRILLS
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}
              style={{ marginBottom: 24 }}
            >
              {drills.map((drill) => (
                <DrillCard
                  key={drill.id}
                  drill={drill}
                  locked={!isDrillFree(drill.id)}
                  onPress={() => {
                    if (!isDrillFree(drill.id)) {
                      triggerPaywall("drill_library_unlock");
                      return;
                    }
                    router.push({
                      pathname: "/drill-detail" as any,
                      params: { id: drill.id },
                    });
                  }}
                />
              ))}
            </ScrollView>

            {/* ── Verbal Breakdown (Voice Button) ─────────────────────────── */}
            <View style={{ paddingHorizontal: 20, marginBottom: 24 }}>
              <Pressable
                onPress={() => {
                  if (!isPremium) {
                    triggerPaywall("coach_pro_unlock");
                    return;
                  }
                  speakBriefing();
                }}
                style={({ pressed }) => ({
                  backgroundColor: isSpeaking ? "#0f2f0f" : pressed ? "#1a3a1a" : CARD,
                  borderRadius: 16,
                  padding: 20,
                  borderWidth: 1,
                  borderColor: isSpeaking ? GREEN : BORDER,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 12,
                })}
              >
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: isSpeaking ? GREEN : GLOW,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ fontSize: 22, color: isSpeaking ? "#000" : GREEN }}>
                    {isSpeaking ? "⏹" : "🎙"}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: WHITE, fontSize: 13, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase" }}>
                    {isSpeaking ? "Stop Playback" : "Verbal Breakdown"}
                  </Text>
                  <Text style={{ color: MUTED, fontSize: 11, marginTop: 2 }}>
                    {isSpeaking ? "Playing your daily briefing..." : "Tap to hear your daily briefing from coachOS"}
                  </Text>
                </View>
              </Pressable>
            </View>

            {/* ── Motivation Line ─────────────────────────────────────────── */}
            <View style={{ paddingHorizontal: 20, marginBottom: 24, alignItems: "center" }}>
              <Text style={{ color: MUTED, fontSize: 12, fontStyle: "italic", textAlign: "center", lineHeight: 18 }}>
                "{insights.motivation}"
              </Text>
            </View>

            {/* ── Quick Actions ───────────────────────────────────────────── */}
            <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
              <Text style={{ color: WHITE, fontSize: 16, fontWeight: "800", letterSpacing: 1, marginBottom: 14 }}>
                ASK COACH
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {quickActions.map((action) => (
                  <Pressable
                    key={action.label}
                    onPress={() => askCoach(action.prompt)}
                    disabled={customLoading}
                    style={({ pressed }) => ({
                      backgroundColor: pressed ? "#1a3a1a" : CARD,
                      borderRadius: 12,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderWidth: 1,
                      borderColor: pressed ? GREEN + "60" : BORDER,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      opacity: customLoading ? 0.5 : 1,
                    })}
                  >
                    <Text style={{ fontSize: 14 }}>{action.emoji}</Text>
                    <Text style={{ color: WHITE, fontSize: 12, fontWeight: "700" }}>
                      {action.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* ── Custom Answer Card ──────────────────────────────────────── */}
            {customLoading && (
              <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
                <View
                  style={{
                    backgroundColor: CARD,
                    borderRadius: 16,
                    padding: 20,
                    borderWidth: 1,
                    borderColor: GREEN + "40",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <ActivityIndicator size="small" color={GREEN} />
                  <Text style={{ color: MUTED, fontSize: 12, letterSpacing: 0.5 }}>
                    coachOS is analyzing...
                  </Text>
                </View>
              </View>
            )}

            {customAnswer && !customLoading && (
              <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
                <View
                  style={{
                    backgroundColor: CARD,
                    borderRadius: 16,
                    padding: 18,
                    borderWidth: 1,
                    borderColor: GREEN + "40",
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ fontSize: 14 }}>💬</Text>
                      <Text style={{ color: GREEN, fontSize: 10, fontWeight: "800", letterSpacing: 1 }}>
                        COACH RESPONSE
                      </Text>
                    </View>
                    <Pressable onPress={() => setCustomAnswer(null)} hitSlop={8}>
                      <Text style={{ color: MUTED, fontSize: 16 }}>✕</Text>
                    </Pressable>
                  </View>
                  <Text style={{ color: WHITE, fontSize: 14, lineHeight: 21 }}>
                    {customAnswer}
                  </Text>
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* ── Bottom Input Bar ──────────────────────────────────────────────── */}
      {!loading && (
        <View
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            backgroundColor: BG,
            borderTopWidth: 1,
            borderTopColor: BORDER,
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 16,
            paddingTop: 10,
            paddingBottom: insets.bottom + 10,
            gap: 10,
          }}
        >
          <View
            style={{
              flex: 1,
              backgroundColor: INPUT_BG,
              borderRadius: 24,
              borderWidth: 1,
              borderColor: isRecording ? "#dc2626" : BORDER,
              paddingHorizontal: 16,
              paddingVertical: Platform.OS === "ios" ? 12 : 8,
            }}
          >
            {isRecording ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#dc2626" }} />
                <Text style={{ color: "#dc2626", fontSize: 14, fontWeight: "600" }}>
                  Recording... release to send
                </Text>
              </View>
            ) : (
              <TextInput
                value={input}
                onChangeText={setInput}
                placeholder="Ask coachOS anything..."
                placeholderTextColor={MUTED}
                style={{ color: WHITE, fontSize: 14 }}
                returnKeyType="send"
                onSubmitEditing={() => {
                  if (input.trim()) {
                    askCoach(input.trim());
                    setInput("");
                  }
                }}
              />
            )}
          </View>

          {/* Mic button */}
          <Pressable
            onPressIn={startRecording}
            onPressOut={stopRecording}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: isRecording ? "#dc2626" : CARD,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor: isRecording ? "#dc2626" : BORDER,
            }}
          >
            <Text style={{ fontSize: 18 }}>🎙</Text>
          </Pressable>

          {/* Send button */}
          {input.trim().length > 0 && (
            <Pressable
              onPress={() => {
                if (input.trim()) {
                  askCoach(input.trim());
                  setInput("");
                }
              }}
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: pressed ? "#16a34a" : GREEN,
                alignItems: "center",
                justifyContent: "center",
              })}
            >
              <Text style={{ color: "#000", fontSize: 18, fontWeight: "700" }}>↑</Text>
            </Pressable>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
