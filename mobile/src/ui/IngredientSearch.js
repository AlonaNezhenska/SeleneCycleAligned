import React, { useState } from "react";
import { View, Text, Pressable, TextInput, Modal, ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowLeft, Search, ScanBarcode, X } from "lucide-react-native";
import { useApp } from "../state/AppState";
import { defaultGrams, amountLabel, byFrequency, rankByQuery } from "../lib/food";
import { lookupBarcode } from "../lib/openFoodFacts";
import { BarcodeScanner } from "./BarcodeScanner";
import { FoodRow, useFoodSearch } from "./food";
import { T, F, TOILE } from "./theme";
import { Body, s } from "./kit";

/* ---------------------------------------------------------------
   INGREDIENT SEARCH — a whole screen for filling a recipe or meal:
   her frequent, recent and favourite foods at hand, search across
   the phone and UK products, and a barcode scan. + adds the usual
   amount; a second tap takes it back out. Done returns to the recipe.
   --------------------------------------------------------------- */

const TABS = [
  ["frequent", "Frequent"],
  ["recent", "Recent"],
  ["favorites", "Favourites"],
];

export const IngredientSearch = ({ visible, title = "Add ingredients", items, onChange, onClose, hidden }) => {
  const { foodLibrary } = useApp();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("frequent");
  const [scanning, setScanning] = useState(false);
  const [note, setNote] = useState(null);
  const { local, remote } = useFoodSearch(query, foodLibrary);
  const q = query.trim();

  const has = (id) => items.some((it) => it.food.id === id);
  const toggle = (food) =>
    onChange(has(food.id) ? items.filter((it) => it.food.id !== food.id) : [...items, { food, grams: defaultGrams(food, foodLibrary.recent) }]);

  const seen = new Set();
  const once = (foods) => foods.filter((f) => !seen.has(f.id) && seen.add(f.id));
  const list = q
    ? [...rankByQuery(once([...local.foods, ...local.everyday]), q), ...once(remote.items)]
    : tab === "frequent"
      ? byFrequency(foodLibrary.recent)
      : tab === "recent"
        ? foodLibrary.recent
        : foodLibrary.favorites;

  const scanned = async (code) => {
    setScanning(false);
    const mine = foodLibrary.foods.find((f) => f.barcode === code);
    const food = mine ?? (await lookupBarcode(code).catch(() => null));
    if (food) {
      if (!has(food.id)) onChange([...items, { food, grams: defaultGrams(food, foodLibrary.recent) }]);
      setNote(`Added ${food.name}.`);
    } else setNote("That barcode isn't known yet. You can create the food yourself.");
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.page} testID="ingredient-search">
        <View style={[s.row, styles.head]}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Done adding" style={[s.row, styles.done]}>
            <ArrowLeft size={18} color={TOILE.navy} />
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <View style={styles.badge} accessibilityLabel={`${items.length} ingredients`}>
            <Text style={styles.badgeText}>{items.length}</Text>
          </View>
        </View>

        <View style={[s.row, styles.search]}>
          <Search size={18} color={T.inkSoft} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search for a food"
            placeholderTextColor={T.inkSoft}
            accessibilityLabel="Find a food to add"
            autoCorrect={false}
            returnKeyType="search"
            style={styles.searchInput}
          />
          {query ? (
            <Pressable onPress={() => setQuery("")} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}>
              <X size={17} color={T.inkSoft} />
            </Pressable>
          ) : (
            <Pressable onPress={() => setScanning(true)} accessibilityRole="button" accessibilityLabel="Scan a barcode" hitSlop={8}>
              <ScanBarcode size={20} color={TOILE.navy} />
            </Pressable>
          )}
        </View>

        {!q && (
          <View style={[s.row, styles.tabs]} accessibilityRole="tablist">
            {TABS.map(([k, label]) => (
              <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={[styles.tab, tab === k && styles.tabOn]}>
                <Text style={[styles.tabText, tab === k && { fontFamily: F.sansSemi, color: T.canvas }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {!!note && (
          <Body size={13} style={{ paddingHorizontal: 20, marginBottom: 6 }}>
            {note}
          </Body>
        )}

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
          {list.map((f) => {
            const g = defaultGrams(f, foodLibrary.recent);
            return (
              <FoodRow
                key={f.id}
                name={f.name}
                sub={[f.brand, amountLabel(f, g)].filter(Boolean).join(", ")}
                kcal={Math.round((f.per100.kcal * g) / 100)}
                hidden={hidden}
                added={has(f.id)}
                onAdd={() => toggle(f)}
                onPress={() => toggle(f)}
              />
            );
          })}
          {!list.length && !q && (
            <Body size={13} style={{ paddingVertical: 14 }}>
              {tab === "favorites" ? "Star a food to keep it here." : "Foods you log will be waiting here."}
            </Body>
          )}
          {q.length >= 3 && remote.status === "loading" && <Body size={13} style={{ paddingVertical: 10 }}>Looking through UK products…</Body>}
          {q && remote.status === "done" && !list.length && <Body size={13} style={{ paddingVertical: 10 }}>Nothing found. Try another spelling.</Body>}
        </ScrollView>

        <BarcodeScanner visible={scanning} onClose={() => setScanning(false)} onScanned={scanned} />
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: T.canvas },
  head: { justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 8, gap: 10 },
  done: { gap: 4, minHeight: 44, paddingHorizontal: 12, borderWidth: 1, borderColor: TOILE.line },
  doneText: { fontFamily: F.sansSemi, fontSize: 15, color: TOILE.navy },
  title: { flex: 1, textAlign: "center", fontFamily: F.serif, fontSize: 20, color: T.ink },
  badge: { minWidth: 44, height: 44, borderWidth: 1.5, borderColor: TOILE.navy, alignItems: "center", justifyContent: "center" },
  badgeText: { fontFamily: F.sansSemi, fontSize: 15, color: TOILE.navy },
  search: { gap: 10, marginHorizontal: 20, marginTop: 14, paddingHorizontal: 14, minHeight: 52, borderWidth: 1.5, borderColor: TOILE.navy, backgroundColor: T.surface },
  searchInput: { flex: 1, fontFamily: F.sans, fontSize: 15.5, color: T.ink, minHeight: 48 },
  tabs: { marginHorizontal: 20, marginTop: 12, marginBottom: 8, borderWidth: 1, borderColor: TOILE.line },
  tab: { flex: 1, minHeight: 42, alignItems: "center", justifyContent: "center" },
  tabOn: { backgroundColor: TOILE.navy },
  tabText: { fontFamily: F.sans, fontSize: 13.5, color: T.ink },
});
