import React, { useState } from "react";
import { View, Text, Alert, Modal, Pressable, ScrollView, StyleSheet } from "react-native";
import { File } from "expo-file-system";
import { Divider, IconButton } from "react-native-paper";
import { router } from "expo-router";
import { ArrowLeft, CalendarCheck, Dumbbell, Flower2, Pencil, Plus, Search, Sparkles, Footprints, Download, Check } from "lucide-react-native";
import { workoutsFromHevy } from "../lib/hevy";
import { getPhase, groupForPhase } from "../shared";
import { useApp } from "../state/AppState";
import { useWorkoutActions, suggestedRoutine } from "../ui/workout";
import { T, F, TOILE } from "../ui/theme";
import { Screen, IconBtn, MenuRow } from "../ui/kit";

/* ---------------------------------------------------------------
   START A WORKOUT — one question: what do you want to do?

   Today's suggestion comes first and is one tap away. Everything else
   is one line each, so there is never a page to work out.
   --------------------------------------------------------------- */

export function WorkoutStart() {
  const { ctx, routines, workouts, customExercises, importWorkouts, todayKey } = useApp();
  // workouts found in a Hevy file, waiting for her to choose which to bring in
  const [found, setFound] = useState(null);
  const [chosen, setChosen] = useState([]);

  /** Read a workouts.csv exported from Hevy and show the workouts not already here. */
  const importHevy = async () => {
    try {
      const picked = await File.pickFileAsync({ mimeTypes: ["text/csv", "text/comma-separated-values", "text/plain", "public.comma-separated-values-text"] });
      if (!picked || picked.canceled) return;
      const file = picked.result ?? picked;
      const { workouts: list, exercises } = workoutsFromHevy(await file.text(), customExercises);
      const have = new Set(workouts.map((w) => w.id));
      const fresh = list.filter((w) => !have.has(w.id)).sort((a, b) => b.startedAt - a.startedAt);
      if (!fresh.length) {
        Alert.alert("Nothing new to import", "Every workout in this file is already here.");
        return;
      }
      setFound({ list: fresh, exercises });
      // today's workouts are ticked to start with; otherwise the latest one
      const today = fresh.filter((w) => w.date === todayKey).map((w) => w.id);
      setChosen(today.length ? today : [fresh[0].id]);
    } catch (e) {
      Alert.alert(
        "That file couldn't be read",
        e?.message === "not-hevy" ? "Choose the workouts.csv file from Hevy: Profile → Settings → Export & import data → Export workouts." : "Try exporting it from Hevy again."
      );
    }
  };
  const pickRange = (days) => {
    const from = new Date(`${todayKey}T00:00:00`);
    from.setDate(from.getDate() - (days - 1));
    setChosen(found.list.filter((w) => w.startedAt >= from.getTime()).map((w) => w.id));
  };
  const bringIn = () => {
    const list = found.list.filter((w) => chosen.includes(w.id));
    const used = new Set(list.flatMap((w) => w.exercises.map((e) => e.id)));
    importWorkouts(list, found.exercises.filter((x) => used.has(x.id)));
    setFound(null);
    Alert.alert(`Imported ${list.length} ${list.length === 1 ? "workout" : "workouts"}`, "Each is on the day it was done, in your history now.");
  };
  const when = (w) => new Date(w.startedAt).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) + ", " + new Date(w.startedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const { begin } = useWorkoutActions();
  const p = ctx.prescription;
  const phase = ctx.calendarKnown ? groupForPhase(getPhase(ctx.day, ctx.length)).key : null;
  const { routine } = suggestedRoutine({ kind: p.kind, mode: p.mode, phase });
  const close = () => (router.canGoBack?.() ? router.back() : router.replace("/workouts"));

  return (
    <Screen>
      <IconBtn label="Back" onPress={close}>
        <ArrowLeft size={20} color={T.ink} />
      </IconBtn>
      <Text accessibilityRole="header" style={styles.question}>
        What do you want to do?
      </Text>

      <MenuRow strong icon={Sparkles} title={routine.name} description={`Suggested for today: ${p.title}`} onPress={() => begin({ name: routine.name, items: routine.exercises, replace: true })} />
      <View style={{ height: 18 }} />
      <MenuRow icon={Plus} title="Empty workout" description="Add exercises as you go" onPress={() => begin({ name: "Workout", replace: true })} />
      <Divider />

      {routines.length > 0 && (
        <>
          <Text style={styles.group}>My routines</Text>
          <View testID="my-routines">
            {routines.map((r) => (
              <View key={r.id}>
                <MenuRow
                  icon={Dumbbell}
                  title={r.name}
                  description={`${r.exercises.length} exercises`}
                  onPress={() => begin({ name: r.name, routineId: r.id, items: r.exercises, replace: true })}
                  right={() => (
                    <IconButton
                      icon={() => <Pencil size={17} color={T.inkSoft} />}
                      onPress={() => router.push({ pathname: "/workout/routine", params: { id: r.id } })}
                      accessibilityLabel={`Edit ${r.name}`}
                      style={{ margin: 0, borderRadius: 0, alignSelf: "center" }}
                    />
                  )}
                />
                <Divider />
              </View>
            ))}
          </View>
          <Text style={styles.group}>Something else</Text>
        </>
      )}

      <MenuRow icon={Search} title="Find a routine" description="Programs for home, gym and travel" onPress={() => router.push("/workout/explore")} />
      <Divider />
      <MenuRow icon={CalendarCheck} title="Make my own routine" description="Save it to use again" onPress={() => router.push("/workout/routine")} />
      <Divider />
      <MenuRow icon={Flower2} title="Yoga or meditation" description="A gentle session" onPress={() => router.push("/workout/place/yoga")} />
      <Divider />
      <MenuRow icon={Footprints} title="Log something you did" description="A walk, class, swim or yoga video" onPress={() => router.push("/activity/add")} />
      <Divider />
      <MenuRow icon={Download} title="Import from Hevy" description="Your workouts.csv, with every exercise and set" onPress={importHevy} />
      <Modal visible={!!found} animationType="slide" onRequestClose={() => setFound(null)}>
        <View style={styles.pickPage} testID="hevy-pick">
          <Text style={styles.question}>Which workouts?</Text>
          <Text style={styles.pickHint}>{`${found?.list.length ?? 0} in this file that aren't here yet.`}</Text>
          <View style={{ flexDirection: "row", gap: 8, marginVertical: 12 }}>
            {[["Today", 1], ["Last 7 days", 7], ["All", 100000]].map(([label, days]) => (
              <Pressable key={label} onPress={() => pickRange(days)} accessibilityRole="button" accessibilityLabel={`Choose ${label.toLowerCase()}`} style={styles.rangeBtn}>
                <Text style={styles.rangeText}>{label}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setChosen([])} accessibilityRole="button" accessibilityLabel="Choose none" style={styles.rangeBtn}>
              <Text style={styles.rangeText}>None</Text>
            </Pressable>
          </View>
          <ScrollView style={{ flex: 1 }}>
            {found?.list.map((w) => {
              const on = chosen.includes(w.id);
              return (
                <Pressable
                  key={w.id}
                  onPress={() => setChosen((c) => (on ? c.filter((x) => x !== w.id) : [...c, w.id]))}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${w.name}, ${when(w)}`}
                  style={styles.pickRow}
                >
                  <View style={[styles.box, on && styles.boxOn]}>{on && <Check size={15} color={T.canvas} strokeWidth={2.6} />}</View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickName}>{w.name}</Text>
                    <Text style={styles.pickHint}>{`${when(w)} · ${w.exercises.length} exercises · ${w.exercises.reduce((n, e) => n + e.sets.length, 0)} sets`}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={{ flexDirection: "row", gap: 10, paddingTop: 12 }}>
            <Pressable onPress={() => setFound(null)} accessibilityRole="button" accessibilityLabel="Cancel import" style={[styles.rangeBtn, { flex: 1, minHeight: 52 }]}>
              <Text style={styles.rangeText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={bringIn}
              disabled={!chosen.length}
              accessibilityRole="button"
              accessibilityLabel="Import chosen workouts"
              style={[styles.importBtn, !chosen.length && { opacity: 0.45 }]}
            >
              <Text style={styles.importText}>{`Import ${chosen.length}`}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pickPage: { flex: 1, backgroundColor: T.canvas, paddingHorizontal: 20, paddingTop: 64, paddingBottom: 34 },
  pickHint: { fontFamily: F.sans, fontSize: 13, color: T.inkSoft },
  pickName: { fontFamily: F.sansMed, fontSize: 15.5, color: T.ink },
  pickRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: TOILE.line },
  box: { width: 24, height: 24, borderWidth: 1.5, borderColor: TOILE.navy, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: TOILE.navy },
  rangeBtn: { minHeight: 40, paddingHorizontal: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: TOILE.line, backgroundColor: T.surface },
  rangeText: { fontFamily: F.sansMed, fontSize: 13.5, color: TOILE.navy },
  importBtn: { flex: 2, minHeight: 52, alignItems: "center", justifyContent: "center", backgroundColor: TOILE.navy },
  importText: { fontFamily: F.sansSemi, fontSize: 15.5, color: T.canvas },
  question: { fontFamily: F.serif, fontSize: 28, lineHeight: 35, color: T.ink, marginTop: 18, marginBottom: 20 },
  group: { fontFamily: F.sansSemi, fontSize: 13, color: T.inkSoft, marginTop: 20, marginBottom: 2 },
});
