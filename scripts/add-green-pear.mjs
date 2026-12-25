// Adds the green pear, asked for by the founder 2026-12-25 for the Snack row.
// Safe append, same pattern as add-pupuru.mjs. Named "Green Pear" because
// "pear" in Nigeria can also mean avocado or ube, which have their own cards.
// Nutrition is owned by food-composition.mjs. Evidence: docs/EVIDENCE.md §25.
import { readFileSync, writeFileSync } from "node:fs";
const FILE = "data/foods.json";
const raw = readFileSync(FILE, "utf8");
const foods = JSON.parse(raw);
const food = {
  id: "green-pear",
  name: "Green Pear",
  aliases: ["green pear", "pear fruit", "foreign pear", "oyinbo pear"],
  category: "fruit",
  role: "fruit",
  carbLoad: "medium",
  gi: "low",
  baseVerdict: "green",
  portionGuidance: "One small green pear, about 6cm across (120g).",
  pairingAdvice: "About 10 groundnuts.",
  frequency: "About 3 times a week.",
  logicNote: "It raises sugar slowly. Eat it whole with the skin. Do not drink it as juice.",
  tags: ["fruit"],
  portionIcon: "whole-fruit",
  carbExchange: "one small green pear",
};
if (foods.some((f) => f.id === food.id)) console.log("green-pear is already there");
else {
  foods.push(food);
  writeFileSync(FILE, JSON.stringify(foods, null, 2) + (raw.endsWith("\n") ? "\n" : ""));
  console.log("added green-pear, now", foods.length);
}
