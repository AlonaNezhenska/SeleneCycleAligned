import { photoUri } from "../lib/photos";
import React, { useState } from "react";
import { View, Text, Pressable, TextInput, Alert, Image, StyleSheet } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Minus, Plus, X, ScanBarcode, Camera, CirclePlus } from "lucide-react-native";
import { IngredientSearch } from "../ui/IngredientSearch";
import { pickPhoto } from "./Photos";
import { BarcodeScanner } from "../ui/BarcodeScanner";
import { useApp } from "../state/AppState";
import { MEAL, newId, quickEntry, foodEntry, amountLabel, itemsTotal, perServing, nutrientsOf } from "../lib/food";
import { RECIPE_CATEGORIES } from "../content/recipes";
import { SectionTitle, kcalText, OLIVE, diaryDay } from "../ui/food";
import { FoodDetail } from "../ui/FoodDetail";
import { T, F } from "../ui/theme";
import { Screen, Body, Serif, Chip, IconBtn, s } from "../ui/kit";

/* ---------------------------------------------------------------
   CREATE — quick add, a new food, a saved meal or a recipe.

   Quick add goes straight into the diary. Foods, meals and recipes are
   saved to the user's own library on this phone, and back up with the
   food diary only if that box is ticked.
   --------------------------------------------------------------- */

const TITLES = { quick: "Quick add", food: "New food", meal: "New meal", recipe: "New recipe" };

const toNum = (v) => {
  const n = parseFloat(String(v).replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

const Field = ({ label, value, onChange, numeric, placeholder, multiline, unit }) => (
  <View style={{ marginBottom: 12 }}>
    <Text style={styles.label}>{label}</Text>
    <View style={[s.row, { gap: 8 }]}>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType={numeric ? "decimal-pad" : "default"}
        placeholder={placeholder}
        placeholderTextColor={T.inkSoft}
        accessibilityLabel={label}
        multiline={multiline}
        style={[styles.input, multiline && { minHeight: 110, textAlignVertical: "top", paddingTop: 12 }]}
      />
      {!!unit && <Body size={13}>{unit}</Body>}
    </View>
  </View>
);

const STEP_MAX = 512;

/** The foods in a recipe or meal: each amount can be changed, and Add
 *  ingredient opens a whole screen of search, favourites and barcode. */
const IngredientPicker = ({ items, onChange, hidden, title }) => {
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  return (
    <View>
      {items.map((it, i) => (
        <View key={`${it.food.id}-${i}`} style={[s.row, styles.itemRow]}>
          <Pressable onPress={() => setEditing(i)} accessibilityRole="button" accessibilityLabel={`${it.food.name}, change amount`} style={{ flex: 1, minHeight: 52, justifyContent: "center" }}>
            <Text style={styles.itemName}>{it.food.name}</Text>
            <Body size={12.5}>{[it.food.brand, amountLabel(it.food, it.grams), hidden ? null : kcalText(nutrientsOf({ food: it.food, grams: it.grams }).kcal)].filter(Boolean).join(" · ")}</Body>
          </Pressable>
          <Pressable onPress={() => onChange(items.filter((_, k) => k !== i))} accessibilityRole="button" accessibilityLabel={`Remove ${it.food.name}`} hitSlop={8} style={styles.iconHit}>
            <X size={18} color={T.inkSoft} />
          </Pressable>
        </View>
      ))}
      <Pressable onPress={() => setAdding(true)} accessibilityRole="button" accessibilityLabel="Add ingredient" style={[s.row, styles.addRow]}>
        <CirclePlus size={24} color={OLIVE} />
        <Text style={styles.addText}>Add ingredient</Text>
      </Pressable>
      <IngredientSearch visible={adding} title={title} items={items} onChange={onChange} onClose={() => setAdding(false)} hidden={hidden} />
      <FoodDetail
        food={editing != null ? items[editing]?.food : null}
        grams={editing != null ? items[editing]?.grams : undefined}
        visible={editing != null}
        hidden={hidden}
        confirmLabel="Done"
        onClose={() => setEditing(null)}
        onConfirm={(g) => {
          onChange(items.map((it, k) => (k === editing ? { ...it, grams: g } : it)));
          setEditing(null);
        }}
      />
    </View>
  );
};

/** The method, one card per step, each with its own number. */
const Steps = ({ steps, onChange }) => (
  <View>
    {steps.map((st, i) => (
      <View key={i} style={styles.stepCard}>
        <View style={[s.row, { justifyContent: "space-between" }]}>
          <Text style={styles.stepTitle}>{`Step ${i + 1}`}</Text>
          <Pressable onPress={() => onChange(steps.filter((_, k) => k !== i))} accessibilityRole="button" accessibilityLabel={`Remove step ${i + 1}`} hitSlop={8} style={styles.iconHit}>
            <X size={18} color="#9B4A3C" />
          </Pressable>
        </View>
        <TextInput
          value={st}
          onChangeText={(v) => onChange(steps.map((x, k) => (k === i ? v.slice(0, STEP_MAX) : x)))}
          placeholder="Type your step here…"
          placeholderTextColor={T.inkSoft}
          accessibilityLabel={`Step ${i + 1}`}
          multiline
          style={styles.stepInput}
        />
        <Body size={11.5}>{`${STEP_MAX - st.length} characters left`}</Body>
      </View>
    ))}
    <Pressable onPress={() => onChange([...steps, ""])} accessibilityRole="button" accessibilityLabel="Add step" style={[s.row, styles.addRow]}>
      <CirclePlus size={24} color={OLIVE} />
      <Text style={styles.addText}>Add step</Text>
    </Pressable>
  </View>
);

export function FoodCreate() {
  const params = useLocalSearchParams();
  const kind = TITLES[params.kind] ? params.kind : "food";
  const meal = MEAL[params.meal] ? params.meal : null;
  const { addFoodEntries, updateFoodEntry, removeFoodEntry, saveToLibrary, removeFromLibrary, foodLibrary, hideNumbers, profile, todayKey, dayAt } = useApp();
  const date = diaryDay(params.date, todayKey);
  // editing one of her own foods, meals or recipes, or a quick add already in the diary:
  // the form starts from it and saving keeps its id
  const shelf = { food: "foods", meal: "meals", recipe: "recipes" }[kind];
  const editing = params.edit
    ? kind === "quick"
      ? (dayAt(date).food?.entries ?? []).find((e) => e.id === params.edit && e.fixed) ?? null
      : foodLibrary[shelf]?.find((x) => x.id === params.edit) ?? null
    : null;
  const [scanning, setScanning] = useState(false);
  const [photo, setPhoto] = useState(kind === "recipe" ? editing?.photo ?? null : null);
  const hidden = hideNumbers || profile.trackingStyle === "Visual plates";
  const [f, setF] = useState({
    name: editing?.name ?? params.name ?? "",
    brand: editing?.brand ?? "",
    barcode: editing?.barcode ?? params.barcode ?? "",
    kcal: editing ? String((editing.per100 ?? editing.fixed)?.kcal ?? "") : "",
    protein: editing ? String((editing.per100 ?? editing.fixed)?.protein ?? "") : "",
    carbs: editing ? String((editing.per100 ?? editing.fixed)?.carbs ?? "") : "",
    fat: editing ? String((editing.per100 ?? editing.fixed)?.fat ?? "") : "",
    per: "100g",
    portionLabel: editing?.serving?.label ?? "",
    portionGrams: editing?.serving?.grams ? String(editing.serving.grams) : "",
    servings: editing?.servings ?? 1,
    minutes: editing?.minutes ? String(editing.minutes) : "",
    category: editing?.category ?? (params.meal === "breakfast" ? "breakfast" : params.meal === "snacks" ? "snack" : params.meal ?? "dinner"),
    vegetarian: editing?.vegetarian ?? false,
  });
  const [items, setItems] = useState(kind === "meal" || kind === "recipe" ? editing?.items ?? [] : []);
  const [steps, setSteps] = useState(kind === "recipe" ? editing?.steps ?? [] : []);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const back = () => (router.canGoBack?.() ? router.back() : router.replace("/nutrition"));

  const portionGrams = toNum(f.portionGrams);
  const perPortion = f.per === "portion";
  const valid =
    kind === "quick"
      ? toNum(f.kcal) > 0
      : kind === "food"
        ? f.name.trim() && f.kcal !== "" && (!perPortion || portionGrams > 0)
        : f.name.trim() && items.length > 0;

  /** The food as Selena keeps it: values per 100 g, with its portion if given. */
  const buildFood = () => {
    const k = perPortion ? 100 / portionGrams : 1;
    return {
      ...(editing ?? {}),
      id: editing?.id ?? `mine:${newId()}`,
      name: f.name.trim(),
      brand: f.brand.trim() || null,
      barcode: f.barcode.trim() || null,
      source: "mine",
      per100: {
        kcal: Math.round(toNum(f.kcal) * k),
        protein: Math.round(toNum(f.protein) * k * 10) / 10,
        carbs: Math.round(toNum(f.carbs) * k * 10) / 10,
        fat: Math.round(toNum(f.fat) * k * 10) / 10,
      },
      serving: portionGrams > 0 ? { label: f.portionLabel.trim() || "1 portion", grams: Math.round(portionGrams) } : null,
    };
  };

  const save = (andAdd) => {
    if (!valid) return;
    if (kind === "quick" && editing) {
      updateFoodEntry(editing.id, { name: f.name.trim() || "Quick add", fixed: { kcal: toNum(f.kcal), protein: toNum(f.protein), carbs: toNum(f.carbs), fat: toNum(f.fat) } }, date);
    } else if (kind === "quick") {
      addFoodEntries([quickEntry(meal ?? "snacks", { name: f.name, kcal: toNum(f.kcal), protein: toNum(f.protein), carbs: toNum(f.carbs), fat: toNum(f.fat) })], date);
    } else if (kind === "food") {
      const food = buildFood();
      saveToLibrary("foods", food);
      if (andAdd && meal) addFoodEntries([foodEntry(meal, food, food.serving?.grams ?? 100)], date);
    } else if (kind === "meal") {
      saveToLibrary("meals", { ...(editing ?? {}), id: editing?.id ?? `mine:${newId()}`, name: f.name.trim(), items });
    } else {
      saveToLibrary("recipes", {
        ...(editing ?? {}),
        id: editing?.id ?? `mine:${newId()}`,
        photo,
        name: f.name.trim(),
        category: f.category,
        phases: editing?.phases ?? [],
        vegetarian: f.vegetarian,
        minutes: toNum(f.minutes) || null,
        servings: f.servings,
        items,
        steps: steps.map((x) => x.trim()).filter(Boolean),
      });
    }
    back();
  };

  const remove = () =>
    Alert.alert(
      kind === "quick" ? "Remove this quick add?" : `Delete this ${kind}?`,
      kind === "quick" ? "It comes out of this meal." : "It goes from your library. Food you already logged stays in your diary.",
      [
        { text: "Keep it", style: "cancel" },
        {
          text: kind === "quick" ? "Remove" : "Delete",
          style: "destructive",
          onPress: () => {
            if (kind === "quick") removeFoodEntry(editing.id, date);
            else removeFromLibrary(shelf, editing.id);
            back();
          },
        },
      ]
    );
  const choosePhoto = async () => {
    const got = await pickPhoto(false);
    if (got?.uri) setPhoto(got.uri);
  };

  const total = kind === "recipe" ? perServing({ items, servings: f.servings }) : itemsTotal(items);

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          {kind === "food" && meal && !editing && (
            <Pressable
              onPress={() => save(true)}
              disabled={!valid}
              accessibilityRole="button"
              accessibilityLabel={`Save and add to ${MEAL[meal].label}`}
              accessibilityState={{ disabled: !valid }}
              style={[styles.primary, !valid && { opacity: 0.45 }]}
            >
              <Text style={styles.primaryText}>{`Save and add to ${MEAL[meal].label}`}</Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => save(false)}
            disabled={!valid}
            accessibilityRole="button"
            accessibilityLabel={kind === "quick" && !editing ? `Add to ${MEAL[meal ?? "snacks"].label}` : "Save"}
            accessibilityState={{ disabled: !valid }}
            style={[kind === "food" && meal && !editing ? styles.ghost : styles.primary, !valid && { opacity: 0.45 }]}
          >
            <Text style={kind === "food" && meal && !editing ? styles.ghostText : styles.primaryText}>{kind === "quick" && !editing ? `Add to ${MEAL[meal ?? "snacks"].label}` : "Save"}</Text>
          </Pressable>
        </View>
      }
    >
      <View style={[s.row, { gap: 12, marginBottom: 18 }]}>
        <IconBtn label="Back" onPress={back}>
          <ArrowLeft size={20} color={T.ink} />
        </IconBtn>
        <Serif size={24} accessibilityRole="header">
          {editing ? `Edit ${kind === "quick" ? "quick add" : kind}` : TITLES[kind]}
        </Serif>
      </View>

      {kind === "quick" && (
        <>
          <Body size={13} style={{ marginBottom: 14 }}>
            For when you just want to note it and move on. Only energy is needed.
          </Body>
          <Field label="Name (optional)" value={f.name} onChange={set("name")} placeholder="e.g. Lunch out" />
          <Field label="Energy" value={f.kcal} onChange={set("kcal")} numeric unit="kcal" />
          <View style={[s.row, { gap: 10 }]}>
            <View style={{ flex: 1 }}>
              <Field label="Protein" value={f.protein} onChange={set("protein")} numeric unit="g" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Carbs" value={f.carbs} onChange={set("carbs")} numeric unit="g" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Fat" value={f.fat} onChange={set("fat")} numeric unit="g" />
            </View>
          </View>
          {editing && (
            <Pressable onPress={remove} accessibilityRole="button" accessibilityLabel="Remove this quick add" style={styles.deleteBtn}>
              <Text style={styles.deleteText}>Remove from this meal</Text>
            </Pressable>
          )}
        </>
      )}

      {kind === "food" && (
        <>
          <Field label="Name" value={f.name} onChange={set("name")} placeholder="e.g. Bread roll" />
          <Field label="Brand (optional)" value={f.brand} onChange={set("brand")} />
          <View style={[s.row, { gap: 8, alignItems: "flex-end" }]}>
            <View style={{ flex: 1 }}>
              <Field label="Barcode (optional)" value={f.barcode} onChange={(v) => set("barcode")(v.replace(/\D/g, ""))} numeric />
            </View>
            <Pressable onPress={() => setScanning(true)} accessibilityRole="button" accessibilityLabel="Scan the barcode" style={styles.scanBtn}>
              <ScanBarcode size={20} color={OLIVE} />
            </Pressable>
          </View>
          <BarcodeScanner
            visible={scanning}
            onClose={() => setScanning(false)}
            onScanned={(code) => {
              set("barcode")(code);
              setScanning(false);
            }}
          />
          <Field label="Portion (optional)" value={f.portionLabel} onChange={set("portionLabel")} placeholder="e.g. 1 roll" />
          <Field label="Portion weight" value={f.portionGrams} onChange={set("portionGrams")} numeric unit="g" />
          <Text style={styles.label}>The values on the label are</Text>
          <View style={[s.row, { gap: 8, marginBottom: 12 }]}>
            <Chip label="Per 100 g" selected={!perPortion} onPress={() => set("per")("100g")} />
            <Chip label="Per portion" selected={perPortion} onPress={() => set("per")("portion")} />
          </View>
          <Field label="Energy" value={f.kcal} onChange={set("kcal")} numeric unit="kcal" />
          <View style={[s.row, { gap: 10 }]}>
            <View style={{ flex: 1 }}>
              <Field label="Protein" value={f.protein} onChange={set("protein")} numeric unit="g" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Carbs" value={f.carbs} onChange={set("carbs")} numeric unit="g" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Fat" value={f.fat} onChange={set("fat")} numeric unit="g" />
            </View>
          </View>
          {perPortion && !(portionGrams > 0) && <Body size={12.5}>Add the portion weight so Selena can work out any amount.</Body>}
          {editing && (
            <Pressable
              onPress={() =>
                Alert.alert("Delete this food?", "It goes from your foods. Food you already logged stays in your diary.", [
                  { text: "Keep it", style: "cancel" },
                  {
                    text: "Delete",
                    style: "destructive",
                    onPress: () => {
                      removeFromLibrary("foods", editing.id);
                      back();
                    },
                  },
                ])
              }
              accessibilityRole="button"
              accessibilityLabel="Delete this food"
              style={styles.deleteBtn}
            >
              <Text style={styles.deleteText}>Delete this food</Text>
            </Pressable>
          )}
          {editing && <Body size={12}>Changes apply from now on. Food you already logged keeps the values it had.</Body>}
        </>
      )}

      {(kind === "meal" || kind === "recipe") && (
        <>
          {kind === "recipe" && (
            <Pressable onPress={choosePhoto} accessibilityRole="button" accessibilityLabel={photo ? "Change the photo" : "Add a photo"} style={styles.photo}>
              {photo ? <Image source={{ uri: photoUri(photo) }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <Text style={{ fontSize: 54 }}>🍲</Text>}
              <View style={styles.photoBtn}>
                <Camera size={20} color={T.canvas} />
              </View>
            </Pressable>
          )}
          <Field label="Name" value={f.name} onChange={set("name")} placeholder={kind === "meal" ? "e.g. Cereal with milk" : "e.g. Mushroom soup"} />
          {kind === "recipe" && (
            <>
              <Text style={styles.label}>Servings it makes</Text>
              <View style={[s.row, { gap: 12, marginBottom: 12 }]}>
                <IconBtn label="Fewer servings" onPress={() => set("servings")(Math.max(1, f.servings - 1))}>
                  <Minus size={16} color={T.ink} />
                </IconBtn>
                <Body size={16} color={T.ink}>
                  {String(f.servings)}
                </Body>
                <IconBtn label="More servings" onPress={() => set("servings")(f.servings + 1)}>
                  <Plus size={16} color={T.ink} />
                </IconBtn>
              </View>
              <Text style={styles.label}>Best for</Text>
              <View style={[s.row, { gap: 8, flexWrap: "wrap", marginBottom: 12 }]}>
                {RECIPE_CATEGORIES.map((c) => (
                  <Chip key={c.key} label={c.label} selected={f.category === c.key} onPress={() => set("category")(c.key)} />
                ))}
                <Chip label="Vegetarian" selected={f.vegetarian} onPress={() => set("vegetarian")(!f.vegetarian)} />
              </View>
              <Field label="Time (optional)" value={f.minutes} onChange={set("minutes")} numeric unit="min" />
            </>
          )}
          <SectionTitle>{kind === "meal" ? "FOODS IN THIS MEAL" : "INGREDIENTS"}</SectionTitle>
          <IngredientPicker items={items} onChange={setItems} hidden={hidden} title={f.name.trim() || TITLES[kind]} />
          {items.length > 0 && !hidden && (
            <Body size={13} style={{ marginTop: 10 }} testID="create-total">
              {`${kind === "recipe" ? "Per serving" : "Altogether"}: ${kcalText(total.kcal)} · protein ${total.protein} g · carbs ${total.carbs} g · fat ${total.fat} g`}
            </Body>
          )}
          {kind === "recipe" && (
            <>
              <SectionTitle>METHOD (OPTIONAL)</SectionTitle>
              <Steps steps={steps} onChange={setSteps} />
            </>
          )}
        </>
      )}
      {editing && (kind === "meal" || kind === "recipe") && (
        <Pressable onPress={remove} accessibilityRole="button" accessibilityLabel={`Delete this ${kind}`} style={styles.deleteBtn}>
          <Text style={styles.deleteText}>{`Delete this ${kind}`}</Text>
        </Pressable>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: F.sansMed, fontSize: 12.5, color: T.inkSoft, marginBottom: 6 },
  input: { flex: 1, minHeight: 48, paddingHorizontal: 16, borderWidth: 1, borderColor: T.hair, backgroundColor: T.surface, fontFamily: F.sans, fontSize: 15.5, color: T.ink },
  scanBtn: { width: 48, height: 48, marginBottom: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: T.hair, backgroundColor: T.surface },
  deleteBtn: { minHeight: 44, alignSelf: "flex-start", justifyContent: "center", marginTop: 14 },
  deleteText: { fontFamily: F.sansMed, fontSize: 14, color: "#9B4A3C", textDecorationLine: "underline" },
  addRow: { gap: 12, minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: T.hair },
  addText: { fontFamily: F.sansMed, fontSize: 16, color: OLIVE },
  stepCard: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: T.hair },
  stepTitle: { fontFamily: F.sansSemi, fontSize: 15.5, color: T.ink },
  stepInput: { minHeight: 70, fontFamily: F.sans, fontSize: 15, color: T.ink, textAlignVertical: "top", paddingVertical: 6 },
  photo: { height: 180, marginHorizontal: -20, marginBottom: 18, alignItems: "center", justifyContent: "center", backgroundColor: T.surface, overflow: "hidden" },
  photoBtn: { position: "absolute", right: 16, bottom: 14, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(27,35,64,0.7)", alignItems: "center", justifyContent: "center" },
  itemRow: { gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: T.hair },
  itemName: { fontFamily: F.sansMed, fontSize: 14.5, color: T.ink },
  iconHit: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  footer: { gap: 8, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 18, backgroundColor: T.canvas, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: T.hair },
  primary: { minHeight: 52, backgroundColor: OLIVE, alignItems: "center", justifyContent: "center" },
  primaryText: { fontFamily: F.sansMed, fontSize: 15.5, color: T.canvas },
  ghost: { minHeight: 48, borderWidth: 1, borderColor: T.hair, alignItems: "center", justifyContent: "center" },
  ghostText: { fontFamily: F.sansMed, fontSize: 14.5, color: T.ink },
});
