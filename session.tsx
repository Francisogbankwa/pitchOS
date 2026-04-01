import React, { useState, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Dimensions,
  StyleSheet,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import SessionTimer, { type SessionTimerHandle } from "@/components/SessionTimer";
import RestCountdown from "@/components/RestCountdown";
import FieldDiagram from "@/components/FieldDiagram";
import { usePlayer } from "@/hooks/usePlayer";
import { usePremium } from "@/hooks/usePremium";
import SessionLimitBanner from "@/components/SessionLimitBanner";
import type { ComposedSession, ComposedDrillSlot } from "@/utils/session-composer";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const BG = "#0a1a0a";
const CARD = "#141e14";
const GREEN = "#22c55e";
const MUTED = "#5a7a5a";
const WHITE = "#ffffff";
const BORDER = "#1e321e";

const PHASE_COLORS: Record<string, string> = {
  warmup: "#f59e0b",
  main: "#22c55e",
  cooldown: "#3b82f6",
};

export default function SessionScreen() {
  const insets = useSafeAreaInsets();
  const { completeTraining } = usePlayer();
  const { canLogSession, triggerPaywall } = usePremium();
  const { sessionData } = useLocalSearchParams<{ sessionData: string }>();
  const session: ComposedSession = JSON.parse(sessionData);

  const [mode, setMode] = useState<"overview" | "executing" | "summary">("overview");
  const [currentDrillIndex, setCurrentDrillIndex] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const timerRef = useRef<SessionTimerHandle>(null);
  const totalSecondsRef = useRef(0);
  const [finalSeconds, setFinalSeconds] = useState(0);
  const [showRest, setShowRest] = useState(false);
  const [expandedDrill, setExpandedDrill] = useState<number | null>(null);

  const currentSlot: ComposedDrillSlot | undefined = session.drills[currentDrillIndex];
  const isLastDrill = currentDrillIndex === session.drills.length - 1;

  // ── Handlers ────────────────────────────────────────────────────────────────

  function handleStart() {
    setMode("executing");
    setTimerRunning(true);
    setCurrentDrillIndex(0);
  }

  function handleNextDrill() {
    if (isLastDrill) {
      setTimerRunning(false);
      const elapsed = timerRef.current?.getElapsed() ?? totalSecondsRef.current;
      setFinalSeconds(elapsed);
      setMode("summary");
      return;
    }
    // Show rest countdown before advancing
    const restSec = currentSlot?.variation?.restSeconds ?? 0;
    if (restSec > 0) {
      setShowRest(true);
    } else {
      setCurrentDrillIndex((prev) => prev + 1);
    }
  }

  function handleRestComplete() {
    setShowRest(false);
    setCurrentDrillIndex((prev) => prev + 1);
  }

  function handleSkip() {
    if (isLastDrill) {
      setTimerRunning(false);
      const elapsed = timerRef.current?.getElapsed() ?? totalSecondsRef.current;
      setFinalSeconds(elapsed);
      setMode("summary");
      return;
    }
    setCurrentDrillIndex((prev) => prev + 1);
  }

  function handleLogTraining() {
    if (!canLogSession) {
      triggerPaywall("session_limit_hit");
      return;
    }
    const elapsed = timerRef.current?.getElapsed() ?? totalSecondsRef.current;
    const totalMinutes = Math.max(1, Math.round(elapsed / 60));
    completeTraining(session.mapToSessionType, session.intensity, totalMinutes);
    router.replace("/performance-detail");
  }

  // ── Formatters ──────────────────────────────────────────────────────────────

  function formatTime(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  // ── Overview Mode ───────────────────────────────────────────────────────────

  function renderOverview() {
    return (
      <View style={{ flex: 1 }}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.sessionTitle}>{session.title}</Text>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text style={styles.closeBtn}>X</Text>
          </Pressable>
        </View>

        {/* Session limit banner */}
        <View style={{ paddingHorizontal: 20 }}>
          <SessionLimitBanner />
        </View>

        {/* Stats row */}
        <View style={styles.statsRow}>
          <View style={styles.pill}>
            <Text style={styles.pillText}>{session.drills.length} DRILLS</Text>
          </View>
          <View style={styles.pill}>
            <Text style={styles.pillText}>{session.estimatedMinutes} MIN</Text>
          </View>
          <View style={[styles.pill, { backgroundColor: GREEN }]}>
            <Text style={[styles.pillText, { color: BG }]}>
              {session.difficulty.toUpperCase()}
            </Text>
          </View>
        </View>

        {/* Drill list */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
          showsVerticalScrollIndicator={false}
        >
          {session.drills.map((slot, idx) => {
            const isExpanded = expandedDrill === idx;
            const phaseColor = PHASE_COLORS[slot.phase] ?? MUTED;
            return (
              <Pressable
                key={`${slot.drill.id}-${idx}`}
                onPress={() => setExpandedDrill(isExpanded ? null : idx)}
                style={styles.drillCard}
              >
                <View style={styles.drillCardHeader}>
                  <View style={[styles.phaseBadge, { backgroundColor: phaseColor }]}>
                    <Text style={styles.phaseBadgeText}>
                      {slot.phase.toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={styles.drillName}>{slot.drill.name}</Text>
                    <Text style={styles.drillDuration}>
                      {slot.drill.durationMinutes} min
                    </Text>
                  </View>
                  <Text style={{ color: MUTED, fontSize: 16 }}>
                    {isExpanded ? "-" : "+"}
                  </Text>
                </View>

                {isExpanded && (
                  <View style={styles.drillExpanded}>
                    <View style={{ alignItems: "center", marginBottom: 12 }}>
                      <FieldDiagram
                        diagram={slot.drill.fieldDiagram}
                        width={SCREEN_WIDTH - 80}
                        height={160}
                        animated={false}
                      />
                    </View>
                    {slot.drill.executionSteps.map((step, sIdx) => (
                      <Text key={sIdx} style={styles.stepText}>
                        {sIdx + 1}. {step}
                      </Text>
                    ))}
                  </View>
                )}
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Start CTA */}
        <View style={[styles.bottomCta, { paddingBottom: insets.bottom + 16 }]}>
          <Pressable style={styles.greenButton} onPress={handleStart}>
            <Text style={styles.greenButtonText}>START SESSION</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ── Execution Mode ──────────────────────────────────────────────────────────

  function renderExecution() {
    if (!currentSlot) return null;
    const { drill, phase, variation } = currentSlot;
    const phaseColor = PHASE_COLORS[phase] ?? MUTED;

    return (
      <View style={{ flex: 1 }}>
        {/* Progress bar */}
        <View style={styles.progressBar}>
          {session.drills.map((_, idx) => {
            let segColor = BORDER;
            if (idx < currentDrillIndex) segColor = GREEN;
            else if (idx === currentDrillIndex) segColor = GREEN;
            return (
              <View
                key={idx}
                style={[
                  styles.progressSegment,
                  {
                    backgroundColor: segColor,
                    opacity: idx === currentDrillIndex ? 1 : idx < currentDrillIndex ? 0.6 : 0.3,
                    flex: 1,
                  },
                ]}
              />
            );
          })}
        </View>

        {/* Close button */}
        <View style={styles.execHeader}>
          <View style={{ width: 32 }} />
          <SessionTimer
            ref={timerRef}
            running={timerRunning}
            style={{ flex: 1 }}
          />
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text style={styles.closeBtn}>X</Text>
          </Pressable>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Phase label */}
          <Text style={[styles.phaseLabel, { color: phaseColor }]}>
            {phase.toUpperCase()}
          </Text>

          {/* Drill name */}
          <Text style={styles.execDrillName}>{drill.name}</Text>

          {/* Field diagram */}
          <View style={{ alignItems: "center", marginVertical: 16 }}>
            <FieldDiagram
              diagram={drill.fieldDiagram}
              width={SCREEN_WIDTH - 40}
              height={200}
            />
          </View>

          {/* Execution steps */}
          <View style={styles.stepsContainer}>
            {drill.executionSteps.map((step, idx) => (
              <Text key={idx} style={styles.execStep}>
                {idx + 1}. {step}
              </Text>
            ))}
          </View>

          {/* Variation info */}
          {variation && (
            <View style={styles.variationRow}>
              <View style={styles.varPill}>
                <Text style={styles.varLabel}>REPS</Text>
                <Text style={styles.varValue}>{variation.reps}</Text>
              </View>
              <View style={styles.varPill}>
                <Text style={styles.varLabel}>SETS</Text>
                <Text style={styles.varValue}>{variation.sets}</Text>
              </View>
              <View style={styles.varPill}>
                <Text style={styles.varLabel}>REST</Text>
                <Text style={styles.varValue}>{variation.restSeconds}s</Text>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Action buttons */}
        <View style={[styles.actionRow, { paddingBottom: insets.bottom + 16 }]}>
          <Pressable style={styles.skipButton} onPress={handleSkip}>
            <Text style={styles.skipButtonText}>SKIP</Text>
          </Pressable>
          <Pressable
            style={[styles.greenButton, { flex: 1, marginLeft: 12 }]}
            onPress={handleNextDrill}
          >
            <Text style={styles.greenButtonText}>
              {isLastDrill ? "COMPLETE SESSION" : "NEXT DRILL"}
            </Text>
          </Pressable>
        </View>

        {/* Rest countdown overlay */}
        <RestCountdown
          seconds={currentSlot.variation?.restSeconds ?? 30}
          onComplete={handleRestComplete}
          visible={showRest}
        />
      </View>
    );
  }

  // ── Summary Mode ────────────────────────────────────────────────────────────

  function renderSummary() {
    return (
      <View style={styles.summaryContainer}>
        <Text style={styles.checkmark}>✓</Text>
        <Text style={styles.summaryTitle}>SESSION COMPLETE</Text>

        <View style={styles.summaryStats}>
          <View style={styles.summaryStatItem}>
            <Text style={styles.summaryStatValue}>{formatTime(finalSeconds)}</Text>
            <Text style={styles.summaryStatLabel}>TOTAL TIME</Text>
          </View>
          <View style={styles.summaryStatItem}>
            <Text style={styles.summaryStatValue}>{session.drills.length}</Text>
            <Text style={styles.summaryStatLabel}>DRILLS</Text>
          </View>
          <View style={styles.summaryStatItem}>
            <Text style={styles.summaryStatValue}>
              {session.intensity.toUpperCase()}
            </Text>
            <Text style={styles.summaryStatLabel}>INTENSITY</Text>
          </View>
        </View>

        <Pressable style={styles.greenButton} onPress={handleLogTraining}>
          <Text style={styles.greenButtonText}>LOG TRAINING</Text>
        </Pressable>
      </View>
    );
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {mode === "overview" && renderOverview()}
      {mode === "executing" && renderExecution()}
      {mode === "summary" && renderSummary()}
    </View>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
  },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  sessionTitle: {
    color: WHITE,
    fontSize: 20,
    fontWeight: "bold",
    flex: 1,
  },
  closeBtn: {
    color: MUTED,
    fontSize: 18,
    fontWeight: "bold",
    width: 32,
    textAlign: "center",
  },

  // Stats row
  statsRow: {
    flexDirection: "row",
    paddingHorizontal: 20,
    marginBottom: 16,
    gap: 8,
  },
  pill: {
    backgroundColor: CARD,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: BORDER,
  },
  pillText: {
    color: WHITE,
    fontSize: 12,
    fontWeight: "bold",
    letterSpacing: 1,
  },

  // Drill cards (overview)
  drillCard: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    marginBottom: 10,
  },
  drillCardHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  phaseBadge: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  phaseBadgeText: {
    color: BG,
    fontSize: 10,
    fontWeight: "bold",
    letterSpacing: 1,
  },
  drillName: {
    color: WHITE,
    fontSize: 15,
    fontWeight: "600",
  },
  drillDuration: {
    color: MUTED,
    fontSize: 12,
    marginTop: 2,
  },
  drillExpanded: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: BORDER,
  },
  stepText: {
    color: MUTED,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 4,
  },

  // Bottom CTA
  bottomCta: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 16,
    backgroundColor: BG,
    borderTopWidth: 1,
    borderTopColor: BORDER,
  },
  greenButton: {
    backgroundColor: GREEN,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
  },
  greenButtonText: {
    color: BG,
    fontSize: 16,
    fontWeight: "bold",
    letterSpacing: 1,
  },

  // Execution mode
  progressBar: {
    flexDirection: "row",
    paddingHorizontal: 20,
    gap: 4,
    marginTop: 8,
    marginBottom: 8,
  },
  progressSegment: {
    height: 4,
    borderRadius: 2,
  },
  execHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  phaseLabel: {
    fontSize: 12,
    fontWeight: "bold",
    letterSpacing: 2,
    marginBottom: 4,
  },
  execDrillName: {
    color: WHITE,
    fontSize: 22,
    fontWeight: "bold",
  },
  stepsContainer: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 16,
    marginBottom: 16,
  },
  execStep: {
    color: WHITE,
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 6,
  },
  variationRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginBottom: 16,
  },
  varPill: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: "center",
    minWidth: 80,
  },
  varLabel: {
    color: MUTED,
    fontSize: 10,
    fontWeight: "bold",
    letterSpacing: 1,
    marginBottom: 4,
  },
  varValue: {
    color: WHITE,
    fontSize: 18,
    fontWeight: "bold",
  },

  // Action buttons
  actionRow: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: BG,
    borderTopWidth: 1,
    borderTopColor: BORDER,
  },
  skipButton: {
    borderWidth: 1,
    borderColor: MUTED,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 24,
    alignItems: "center",
  },
  skipButtonText: {
    color: MUTED,
    fontSize: 14,
    fontWeight: "bold",
    letterSpacing: 1,
  },

  // Summary
  summaryContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  checkmark: {
    color: GREEN,
    fontSize: 64,
    marginBottom: 16,
  },
  summaryTitle: {
    color: WHITE,
    fontSize: 28,
    fontWeight: "bold",
    letterSpacing: 2,
    marginBottom: 32,
  },
  summaryStats: {
    flexDirection: "row",
    justifyContent: "space-around",
    width: "100%",
    marginBottom: 48,
  },
  summaryStatItem: {
    alignItems: "center",
  },
  summaryStatValue: {
    color: WHITE,
    fontSize: 24,
    fontWeight: "bold",
    marginBottom: 4,
  },
  summaryStatLabel: {
    color: MUTED,
    fontSize: 10,
    fontWeight: "bold",
    letterSpacing: 1,
  },
});
