import { items as catalogueItems } from "@/lib/mock-data";
import {
  OutletDemand,
  ProductionBatch,
  Recipe,
  RecipeIngredient,
  RecipeOtherCost,
  RecipeOutputType,
  RecipeOutputUnit,
  RecipeStatus,
  RecipeVersion,
  ScaleUpTrial,
  SemiPreparedBatch,
  SopStep,
} from "@/types/recipes";

function catRef(idx: number) {
  return catalogueItems[idx] ?? catalogueItems[0];
}

// Stable Catalogue references
const rice = catRef(0); // Basmati Rice
const jasmine = catRef(1); // Jasmine Rice
const flour = catRef(3); // All Purpose Flour
const wheat = catRef(4); // Whole Wheat Flour
const pasta = catRef(5); // Spaghetti
const lentils = catRef(7); // Red Lentils
const chickpeas = catRef(8); // Chickpeas
const pepper = catRef(9); // Black Pepper Whole
const cumin = catRef(10); // Cumin Seeds
const turmeric = catRef(11); // Turmeric Powder
const chili = catRef(12); // Chili Powder
const soy = catRef(13); // Soy Sauce
const tomatoPaste = catRef(14); // Tomato Paste
const oliveOil = catRef(15); // Olive Oil Extra Virgin
const sunOil = catRef(16); // Sunflower Oil
const milk = catRef(17); // Full Cream Milk
const cream = catRef(18); // Cooking Cream
const cheddar = catRef(19); // Cheddar Cheese
const mozzarella = catRef(20); // Mozzarella
const butter = catRef(21); // Unsalted Butter
const ghee = catRef(22); // Ghee
const eggs = catRef(23); // Fresh Eggs
const spinach = catRef(24); // Spinach
const lettuce = catRef(25); // Lettuce Iceberg
const potatoes = catRef(26); // Potatoes
const onions = catRef(27); // Onions
const carrots = catRef(28); // Carrots
const chicken = catRef(40); // Chicken Breast
const salmon = catRef(44); // Salmon Fillet
const bread = catRef(53); // White Bread Loaf
const croissant = catRef(54); // Croissants
const coffee = catRef(51); // Coffee Beans

function makeIng(
  id: string,
  item: ReturnType<typeof catRef>,
  qty: number,
  unitCost: number,
  scalingRule: RecipeIngredient["scalingRule"] = "Batch-based",
  lossPct = 2,
  critical = true,
  isSemiPrepared = false
): RecipeIngredient {
  const pack = item.packs[0];
  return {
    id,
    itemId: item.id,
    packId: pack?.id,
    brand: pack?.brand ?? "Hotel Grade",
    standardQty: qty,
    unit: item.baseUnit,
    scalingRule,
    lossPct,
    priceBasis: "Item Average Cost",
    unitCost,
    critical,
    isSemiPrepared,
  };
}

function makeCosts(fuel: number, labourMin: number, pack: number): RecipeOtherCost[] {
  return [
    { id: `oc-f-${Math.random().toString(36).slice(2, 6)}`, label: "Fuel / Gas", category: "Fuel / Gas", amount: fuel },
    { id: `oc-l-${Math.random().toString(36).slice(2, 6)}`, label: "Kitchen Labour", category: "Labour", amount: labourMin * 4, labourMinutes: labourMin },
    { id: `oc-p-${Math.random().toString(36).slice(2, 6)}`, label: "Packaging / Containers", category: "Packaging", amount: pack },
  ];
}

function makeSteps(steps: [string, string, number, number | undefined, boolean, string?, string?][]): SopStep[] {
  return steps.map((s, idx) => ({
    id: `sop-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
    stepNumber: idx + 1,
    instruction: s[0],
    equipment: s[1],
    timeMinutes: s[2],
    temperatureC: s[3],
    controlPoint: s[4],
    limitSpec: s[5],
    correctionInstructions: s[6],
  }));
}

const defaultQual = (coreTempC = 75, dispatchTempC = 65) => ({
  taste: 4,
  salt: 4,
  spice: 3,
  texture: 4,
  colour: 4,
  aroma: 5,
  expectedWeightPerUnit: 1,
  coreTempC,
  dispatchTempC,
});

interface SeedSpec {
  id: string;
  code: string;
  name: string;
  category: string;
  outputItem: ReturnType<typeof catRef>;
  outputType: RecipeOutputType;
  outputQty: number;
  outputUnit: RecipeOutputUnit;
  status: RecipeStatus;
  yieldPct: number;
  shelfLifeHours: number;
  storage: string;
  ingredients: RecipeIngredient[];
  otherCosts: RecipeOtherCost[];
  steps: SopStep[];
  coreTemp?: number;
  dispatchTemp?: number;
}

const recipeSpecs: SeedSpec[] = [
  {
    id: "rcp-1",
    code: "RCP-0001",
    name: "Idli Batter (Fermented)",
    category: "Breakfast",
    outputItem: rice,
    outputType: "Semi-Prepared",
    outputQty: 20,
    outputUnit: "kg",
    status: "Approved",
    yieldPct: 96,
    shelfLifeHours: 48,
    storage: "Chiller 2°C – 4°C in covered food-grade tubs",
    ingredients: [
      makeIng("ing-1a", rice, 10, 118, "Batch-based", 1, true),
      makeIng("ing-1b", lentils, 3.5, 135, "Batch-based", 1, true),
      makeIng("ing-1c", cumin, 0.2, 320, "Fixed", 0, false),
    ],
    otherCosts: makeCosts(45, 50, 20),
    steps: makeSteps([
      ["Wash rice and urad dal separately 3 times and soak in filtered water for 5 hours.", "SS Soaking Vat", 15, 24, false],
      ["Wet-grind urad dal until light and fluffy; grind rice to fine rava consistency.", "Tilting Wet Grinder", 35, 28, true, "Batter temp < 32°C", "Add chilled ice water in small splashes if grinder overheats."],
      ["Combine batter with rock salt, mix thoroughly by hand, and ferment overnight.", "Fermentation Cabinet", 480, 30, true, "pH 4.2 – 4.6, 2x rise", "Extend fermentation by 90 mins if ambient temperature is below 26°C."],
    ]),
    coreTemp: 28,
    dispatchTemp: 4,
  },
  {
    id: "rcp-2",
    code: "RCP-0002",
    name: "Steamed Soft Idli (Banquet)",
    category: "Breakfast",
    outputItem: bread,
    outputType: "Finished Dish",
    outputQty: 200,
    outputUnit: "NOS",
    status: "Approved",
    yieldPct: 98,
    shelfLifeHours: 6,
    storage: "Hot Bain-Marie at 65°C+",
    ingredients: [
      makeIng("ing-2a", rice, 12, 118, "Batch-based", 2, true, true),
      makeIng("ing-2b", ghee, 0.5, 580, "Taste-adjusted", 1, false),
    ],
    otherCosts: makeCosts(60, 35, 30),
    steps: makeSteps([
      ["Grease idli moulds lightly with melted ghee and pour fermented batter 3/4 full.", "Idli Steamer Trays", 10, undefined, false],
      ["Steam in high-pressure idli steamer for 11 minutes.", "Combi / Idli Steamer", 11, 100, true, "Core temp >= 85°C", "Steam 2 additional minutes if centre feels sticky on skewer test."],
      ["Rest 2 minutes, unmould using wet spoon, and transfer to insulated chafing pan.", "Hot Holding Cabinet", 5, 70, true, "Hold >= 65°C", "Return to steamer for 60s if holding temp drops below 62°C."],
    ]),
    coreTemp: 88,
    dispatchTemp: 68,
  },
  {
    id: "rcp-3",
    code: "RCP-0003",
    name: "Dosa Batter (Crisp)",
    category: "Breakfast",
    outputItem: wheat,
    outputType: "Semi-Prepared",
    outputQty: 18,
    outputUnit: "kg",
    status: "Approved",
    yieldPct: 95,
    shelfLifeHours: 48,
    storage: "Chiller 2°C – 4°C",
    ingredients: [
      makeIng("ing-3a", rice, 9, 118, "Batch-based", 1, true),
      makeIng("ing-3b", lentils, 3, 135, "Batch-based", 1, true),
    ],
    otherCosts: makeCosts(40, 45, 20),
    steps: makeSteps([
      ["Soak parboiled rice and lentils for 4.5 hours.", "Soaking Vat", 15, 25, false],
      ["Grind to smooth flowing batter and ferment 8 hours.", "Wet Grinder", 30, 30, true, "Temp < 32°C", "Use chilled water during grinding."],
    ]),
  },
  {
    id: "rcp-4",
    code: "RCP-0004",
    name: "Coconut Chutney (Fresh)",
    category: "Chutney & Condiments",
    outputItem: milk,
    outputType: "Semi-Prepared",
    outputQty: 8,
    outputUnit: "kg",
    status: "Approved",
    yieldPct: 94,
    shelfLifeHours: 24,
    storage: "Chiller 2°C – 4°C (Consume same/next day)",
    ingredients: [
      makeIng("ing-4a", chickpeas, 1.5, 110, "Batch-based", 2, true),
      makeIng("ing-4b", sunOil, 0.4, 140, "Fixed", 0, false),
      makeIng("ing-4c", chili, 0.15, 290, "Taste-adjusted", 1, false),
    ],
    otherCosts: makeCosts(15, 25, 15),
    steps: makeSteps([
      ["Grind roasted Bengal gram, green chilies, and ginger with chilled water.", "Heavy Duty Mixer", 12, 10, true, "Temp <= 12°C", "Add ice cubes while grinding to prevent souring."],
      ["Prepare mustard-curry leaf tempering in hot oil and fold in.", "Tempering Pan", 5, 140, false],
    ]),
    coreTemp: 8,
    dispatchTemp: 5,
  },
  {
    id: "rcp-5",
    code: "RCP-0005",
    name: "Tomato Chutney (Spiced)",
    category: "Chutney & Condiments",
    outputItem: tomatoPaste,
    outputType: "Semi-Prepared",
    outputQty: 10,
    outputUnit: "kg",
    status: "Approved",
    yieldPct: 90,
    shelfLifeHours: 72,
    storage: "Chiller 2°C – 4°C",
    ingredients: [
      makeIng("ing-5a", tomatoPaste, 6, 145, "Batch-based", 3, true),
      makeIng("ing-5b", onions, 3, 45, "Batch-based", 5, true),
      makeIng("ing-5c", sunOil, 0.8, 140, "Batch-based", 1, true),
      makeIng("ing-5d", chili, 0.25, 290, "Taste-adjusted", 1, false),
    ],
    otherCosts: makeCosts(35, 35, 20),
    steps: makeSteps([
      ["Sauté sliced onions in sunflower oil until translucent.", "Tilting Brat Pan", 15, 130, false],
      ["Add tomato base and chili powder; simmer until oil separates.", "Tilting Brat Pan", 25, 95, true, "Core temp >= 85°C", "Simmer additional 5 mins if watery."],
    ]),
  },
  {
    id: "rcp-6",
    code: "RCP-0006",
    name: "Prepared Makhani Gravy",
    category: "Gravy & Curries",
    outputItem: cream,
    outputType: "Semi-Prepared",
    outputQty: 25,
    outputUnit: "kg",
    status: "Approved",
    yieldPct: 88,
    shelfLifeHours: 72,
    storage: "Blast chill to 4°C within 90 mins",
    ingredients: [
      makeIng("ing-6a", tomatoPaste, 14, 145, "Batch-based", 3, true),
      makeIng("ing-6b", butter, 3, 520, "Batch-based", 1, true),
      makeIng("ing-6c", cream, 2.5, 260, "Batch-based", 2, true),
      makeIng("ing-6d", chili, 0.3, 290, "Taste-adjusted", 1, false),
    ],
    otherCosts: makeCosts(95, 75, 35),
    steps: makeSteps([
      ["Simmer tomato puree with whole spices and ginger-garlic for 40 mins.", "Steam Jacket Kettle", 40, 98, false],
      ["Pass through fine chinois, finish with butter and cream.", "Immersion Blender", 20, 88, true, "Core temp >= 82°C", "Re-boil for 3 mins before blast chilling."],
    ]),
  },
  {
    id: "rcp-7",
    code: "RCP-0007",
    name: "Butter Chicken (Signature)",
    category: "Gravy & Curries",
    outputItem: chicken,
    outputType: "Finished Dish",
    outputQty: 15,
    outputUnit: "kg",
    status: "Approved",
    yieldPct: 92,
    shelfLifeHours: 24,
    storage: "Hot pass at 65°C+",
    ingredients: [
      makeIng("ing-7a", chicken, 10, 290, "Batch-based", 4, true),
      makeIng("ing-7b", cream, 6, 260, "Batch-based", 2, true, true),
      makeIng("ing-7c", butter, 1.2, 520, "Batch-based", 1, true),
    ],
    otherCosts: makeCosts(80, 55, 25),
    steps: makeSteps([
      ["Char-roast marinated chicken tikka in tandoor until 80% cooked.", "Tandoor", 18, 260, true, "Core temp >= 74°C", "Return skewers to tandoor for 3 mins if under 74°C."],
      ["Simmer chicken in Prepared Makhani Gravy and finish with butter.", "Heavy Kadai", 15, 90, true, "Dispatch >= 68°C", "Bring to gentle boil before plating."],
    ]),
  },
  {
    id: "rcp-8",
    code: "RCP-0008",
    name: "Hyderabadi Chicken Biryani",
    category: "Rice & Biryani",
    outputItem: jasmine,
    outputType: "Finished Dish",
    outputQty: 20,
    outputUnit: "kg",
    status: "Approved",
    yieldPct: 94,
    shelfLifeHours: 12,
    storage: "Hot dum handi at 65°C+",
    ingredients: [
      makeIng("ing-8a", rice, 9, 118, "Batch-based", 2, true),
      makeIng("ing-8b", chicken, 10, 290, "Batch-based", 3, true),
      makeIng("ing-8c", ghee, 1.5, 580, "Batch-based", 1, true),
      makeIng("ing-8d", onions, 3, 45, "Batch-based", 8, true),
    ],
    otherCosts: makeCosts(110, 85, 40),
    steps: makeSteps([
      ["Parboil soaked basmati rice to 70% doneness with whole spices.", "Rice Boiler", 12, 100, false],
      ["Layer over spiced chicken in heavy handi, seal with dough, and dum cook.", "Dum Range", 35, 92, true, "Core temp >= 78°C", "Continue dum on low flame for 8 mins if core temp < 78°C."],
    ]),
  },
  {
    id: "rcp-9",
    code: "RCP-0009",
    name: "Classic Butter Croissant",
    category: "Bakery & Pastry",
    outputItem: croissant,
    outputType: "Finished Dish",
    outputQty: 120,
    outputUnit: "NOS",
    status: "Approved",
    yieldPct: 95,
    shelfLifeHours: 24,
    storage: "Dry bakery rack / display",
    ingredients: [
      makeIng("ing-9a", flour, 6, 46, "Batch-based", 2, true),
      makeIng("ing-9b", butter, 3.2, 520, "Batch-based", 1, true),
      makeIng("ing-9c", milk, 2, 64, "Batch-based", 1, true),
    ],
    otherCosts: makeCosts(90, 95, 35),
    steps: makeSteps([
      ["Mix détrempe dough, chill 2 hours, and laminate with butter block (3x3 folds).", "Dough Sheeter", 45, 14, true, "Dough temp <= 16°C", "Chill in blast chiller 15 mins if butter starts softening."],
      ["Proof shaped croissants and bake at 195°C for 18 minutes.", "Deck Oven", 18, 195, true, "Golden crust, core 92°C", "Rotate trays and bake 2 mins longer if pale."],
    ]),
  },
  {
    id: "rcp-10",
    code: "RCP-0010",
    name: "Grilled Atlantic Salmon",
    category: "Continental Mains",
    outputItem: salmon,
    outputType: "Finished Dish",
    outputQty: 30,
    outputUnit: "NOS",
    status: "Approved",
    yieldPct: 92,
    shelfLifeHours: 4,
    storage: "Serve immediately",
    ingredients: [
      makeIng("ing-10a", salmon, 6, 1650, "Batch-based", 5, true),
      makeIng("ing-10b", oliveOil, 0.5, 780, "Fixed", 1, false),
      makeIng("ing-10c", butter, 0.4, 520, "Taste-adjusted", 0, false),
    ],
    otherCosts: makeCosts(50, 40, 20),
    steps: makeSteps([
      ["Portion salmon fillets to 180g, season with sea salt and cracked pepper.", "Prep Table", 10, 4, false],
      ["Sear skin-side down on flat-top grill and baste with herb butter.", "Flat-top Grill", 8, 210, true, "Core temp 62°C", "Finish in combi oven 2 mins if core < 60°C."],
    ]),
    coreTemp: 62,
    dispatchTemp: 60,
  },
  {
    id: "rcp-11",
    code: "RCP-0011",
    name: "Spaghetti Aglio e Olio",
    category: "Continental Mains",
    outputItem: pasta,
    outputType: "Finished Dish",
    outputQty: 10,
    outputUnit: "kg",
    status: "Approved",
    yieldPct: 97,
    shelfLifeHours: 4,
    storage: "Hot pass",
    ingredients: [
      makeIng("ing-11a", pasta, 5, 140, "Batch-based", 1, true),
      makeIng("ing-11b", oliveOil, 0.8, 780, "Batch-based", 1, true),
      makeIng("ing-11c", pepper, 0.08, 450, "Taste-adjusted", 0, false),
    ],
    otherCosts: makeCosts(30, 25, 10),
    steps: makeSteps([
      ["Boil spaghetti al dente in salted water.", "Pasta Boiler", 9, 100, false],
      ["Emulsify garlic-infused olive oil with pasta water and toss.", "Sauté Pan", 5, 120, true, "Dispatch >= 68°C", "Toss 30s longer over flame."],
    ]),
  },
  {
    id: "rcp-12",
    code: "RCP-0012",
    name: "Crisp Caesar Salad Base",
    category: "Salads & Cold",
    outputItem: lettuce,
    outputType: "Finished Dish",
    outputQty: 12,
    outputUnit: "kg",
    status: "Approved",
    yieldPct: 90,
    shelfLifeHours: 8,
    storage: "Chiller 2°C – 4°C",
    ingredients: [
      makeIng("ing-12a", lettuce, 9, 120, "Batch-based", 8, true),
      makeIng("ing-12b", cheddar, 1.5, 480, "Batch-based", 1, true),
      makeIng("ing-12c", oliveOil, 0.6, 780, "Batch-based", 1, true),
    ],
    otherCosts: makeCosts(10, 30, 15),
    steps: makeSteps([
      ["Sanitize and spin-dry romaine/iceberg leaves.", "Salad Spinner", 15, 4, true, "Leaf temp <= 5°C", "Chill in walk-in 15 mins before plating."],
    ]),
    coreTemp: 4,
    dispatchTemp: 5,
  },
  {
    id: "rcp-13",
    code: "RCP-0013",
    name: "Spinach & Mozzarella Quiche",
    category: "Bakery & Pastry",
    outputItem: mozzarella,
    outputType: "Finished Dish",
    outputQty: 24,
    outputUnit: "NOS",
    status: "Trial",
    yieldPct: 94,
    shelfLifeHours: 24,
    storage: "Chiller 4°C, reheat before service",
    ingredients: [
      makeIng("ing-13a", flour, 2.5, 46, "Batch-based", 2, true),
      makeIng("ing-13b", spinach, 3, 85, "Batch-based", 10, true),
      makeIng("ing-13c", mozzarella, 2, 540, "Batch-based", 1, true),
      makeIng("ing-13d", eggs, 36, 8, "Batch-based", 0, true),
    ],
    otherCosts: makeCosts(55, 50, 20),
    steps: makeSteps([
      ["Blind-bake shortcrust pastry shells at 180°C for 12 mins.", "Deck Oven", 12, 180, false],
      ["Fill with wilted spinach, egg custard, and mozzarella; bake 25 mins.", "Combi Oven", 25, 170, true, "Core temp >= 76°C", "Bake 4 extra minutes if centre jiggles."],
    ]),
  },
  {
    id: "rcp-14",
    code: "RCP-0014",
    name: "Spiced Potato Croquettes",
    category: "Snacks & Starters",
    outputItem: potatoes,
    outputType: "Finished Dish",
    outputQty: 100,
    outputUnit: "NOS",
    status: "Trial",
    yieldPct: 93,
    shelfLifeHours: 12,
    storage: "Chilled raw, fry to order",
    ingredients: [
      makeIng("ing-14a", potatoes, 8, 38, "Batch-based", 6, true),
      makeIng("ing-14b", cheddar, 1.2, 480, "Batch-based", 1, true),
      makeIng("ing-14c", sunOil, 2, 140, "Fixed", 5, true),
    ],
    otherCosts: makeCosts(40, 45, 15),
    steps: makeSteps([
      ["Boil, mash, and season potatoes; shape around cheddar cubes.", "Prep Table", 30, undefined, false],
      ["Crumb-coat and deep fry at 175°C until golden.", "Deep Fryer", 6, 175, true, "Oil temp 172–178°C", "Allow fryer recovery before next basket."],
    ]),
  },
  {
    id: "rcp-15",
    code: "RCP-0015",
    name: "Turmeric Latte Premix",
    category: "Beverages",
    outputItem: turmeric,
    outputType: "Semi-Prepared",
    outputQty: 5,
    outputUnit: "kg",
    status: "Draft",
    yieldPct: 98,
    shelfLifeHours: 720,
    storage: "Airtight dry jar",
    ingredients: [
      makeIng("ing-15a", turmeric, 2.5, 220, "Batch-based", 1, true),
      makeIng("ing-15b", pepper, 0.3, 450, "Batch-based", 1, true),
    ],
    otherCosts: makeCosts(10, 20, 25),
    steps: makeSteps([
      ["Sift turmeric and freshly ground black pepper together.", "Dry Prep", 15, undefined, false],
    ]),
  },
  {
    id: "rcp-16",
    code: "RCP-0016",
    name: "Cold Brew Espresso Concentrate",
    category: "Beverages",
    outputItem: coffee,
    outputType: "Semi-Prepared",
    outputQty: 10,
    outputUnit: "kg",
    status: "Approved",
    yieldPct: 85,
    shelfLifeHours: 96,
    storage: "Chiller 2°C – 4°C",
    ingredients: [
      makeIng("ing-16a", coffee, 2.5, 920, "Batch-based", 2, true),
    ],
    otherCosts: makeCosts(5, 20, 25),
    steps: makeSteps([
      ["Coarse-grind beans and steep in filtered cold water for 16 hours.", "Cold Brew Tower", 960, 4, true, "Chiller <= 5°C", "Discard if temperature rises above 8°C."],
    ]),
    coreTemp: 4,
    dispatchTemp: 4,
  },
  {
    id: "rcp-17",
    code: "RCP-0017",
    name: "Glazed Baby Carrots (Old)",
    category: "Sides & Accompaniments",
    outputItem: carrots,
    outputType: "Finished Dish",
    outputQty: 8,
    outputUnit: "kg",
    status: "Retired",
    yieldPct: 90,
    shelfLifeHours: 8,
    storage: "Hot pass",
    ingredients: [
      makeIng("ing-17a", carrots, 7, 55, "Batch-based", 8, true),
      makeIng("ing-17b", butter, 0.6, 520, "Batch-based", 0, true),
    ],
    otherCosts: makeCosts(20, 25, 10),
    steps: makeSteps([
      ["Blanch baby carrots and glaze in butter.", "Sauté Pan", 15, 90, false],
    ]),
  },
  {
    id: "rcp-18",
    code: "RCP-0018",
    name: "Teriyaki Glazed Chicken",
    category: "Asian Kitchen",
    outputItem: soy,
    outputType: "Finished Dish",
    outputQty: 10,
    outputUnit: "kg",
    status: "Draft",
    yieldPct: 92,
    shelfLifeHours: 12,
    storage: "Hot pass",
    ingredients: [
      makeIng("ing-18a", chicken, 7, 290, "Batch-based", 3, true),
      makeIng("ing-18b", soy, 1.5, 190, "Batch-based", 1, true),
    ],
    otherCosts: makeCosts(35, 30, 15),
    steps: makeSteps([
      ["Sear chicken thighs and glaze with reduced soy-mirin sauce.", "Wok Range", 15, 165, true, "Core temp >= 74°C", "Simmer 2 mins longer."],
    ]),
  },
];

export const initialRecipes: Recipe[] = recipeSpecs.map((spec) => {
  const versionId = `${spec.id}-v1`;
  const isApproved = spec.status === "Approved";
  const versions: RecipeVersion[] = [
    {
      id: versionId,
      recipeId: spec.id,
      versionNumber: 1,
      status: spec.status,
      outputQty: spec.outputQty,
      outputUnit: spec.outputUnit,
      expectedYieldPct: spec.yieldPct,
      shelfLifeHours: spec.shelfLifeHours,
      storageInstructions: spec.storage,
      ingredients: spec.ingredients,
      otherCosts: spec.otherCosts,
      sopSteps: spec.steps,
      qualitySpec: defaultQual(spec.coreTemp ?? 75, spec.dispatchTemp ?? 65),
      approvedBy: isApproved ? "Kitchen Head" : undefined,
      approvedAt: isApproved ? "2026-11-10T10:00:00.000Z" : undefined,
      createdBy: "Kitchen Head",
      createdAt: "2026-11-05T09:00:00.000Z",
      updatedAt: "2026-11-28T11:00:00.000Z",
    },
  ];

  // Add a Draft v2 on Idli Batter so multiple versions are visible immediately
  if (spec.id === "rcp-1") {
    versions.push({
      ...versions[0],
      id: "rcp-1-v2",
      versionNumber: 2,
      status: "Draft",
      notes: "Testing 5% higher urad dal ratio for fluffier banquet idlis",
      approvedBy: undefined,
      approvedAt: undefined,
      updatedAt: "2026-12-01T14:30:00.000Z",
    });
  }

  return {
    id: spec.id,
    code: spec.code,
    name: spec.name,
    category: spec.category,
    outputItemId: spec.outputItem.id,
    outputType: spec.outputType,
    owner: "Chef Arjun (Kitchen Head)",
    activeVersionId: versionId,
    versions,
    updatedAt: "2026-12-01T14:30:00.000Z",
  };
});

export const initialTrials: ScaleUpTrial[] = [
  // 3 passing full-size trials for Approved rcp-1 v1
  {
    id: "trl-1",
    recipeId: "rcp-1",
    versionId: "rcp-1-v1",
    versionNumber: 1,
    trialCode: "TRL-0001",
    trialSize: "Full-Size Batch",
    trialQty: 20,
    outputUnit: "kg",
    expectedYieldPct: 96,
    actualYieldPct: 95.5,
    actualCost: 1795,
    timeTakenMinutes: 48,
    qualityScoreAvg: 4.7,
    passed: true,
    remarks: "Excellent fermentation rise and spongy texture.",
    recordedBy: "Kitchen Head",
    recordedAt: "2026-11-06T11:00:00.000Z",
  },
  {
    id: "trl-2",
    recipeId: "rcp-1",
    versionId: "rcp-1-v1",
    versionNumber: 1,
    trialCode: "TRL-0002",
    trialSize: "Full-Size Batch",
    trialQty: 20,
    outputUnit: "kg",
    expectedYieldPct: 96,
    actualYieldPct: 96.2,
    actualCost: 1780,
    timeTakenMinutes: 46,
    qualityScoreAvg: 4.8,
    passed: true,
    remarks: "Consistent across second batch.",
    recordedBy: "Kitchen Head",
    recordedAt: "2026-11-08T11:00:00.000Z",
  },
  {
    id: "trl-3",
    recipeId: "rcp-1",
    versionId: "rcp-1-v1",
    versionNumber: 1,
    trialCode: "TRL-0003",
    trialSize: "Full-Size Batch",
    trialQty: 20,
    outputUnit: "kg",
    expectedYieldPct: 96,
    actualYieldPct: 96.0,
    actualCost: 1788,
    timeTakenMinutes: 47,
    qualityScoreAvg: 4.9,
    passed: true,
    remarks: "3rd consecutive full-size pass — promoted to Approved.",
    recordedBy: "Kitchen Head",
    recordedAt: "2026-11-10T09:45:00.000Z",
  },
  // rcp-13 (Trial): 2 consecutive passing full-size trials — 1 more full-size pass promotes it!
  {
    id: "trl-4",
    recipeId: "rcp-13",
    versionId: "rcp-13-v1",
    versionNumber: 1,
    trialCode: "TRL-0004",
    trialSize: "Pilot Batch",
    trialQty: 12,
    outputUnit: "NOS",
    expectedYieldPct: 94,
    actualYieldPct: 91,
    actualCost: 980,
    timeTakenMinutes: 42,
    qualityScoreAvg: 4.1,
    passed: true,
    remarks: "Pilot batch crisp crust; slightly pale top.",
    recordedBy: "Kitchen Head",
    recordedAt: "2026-11-28T10:00:00.000Z",
  },
  {
    id: "trl-5",
    recipeId: "rcp-13",
    versionId: "rcp-13-v1",
    versionNumber: 1,
    trialCode: "TRL-0005",
    trialSize: "Full-Size Batch",
    trialQty: 24,
    outputUnit: "NOS",
    expectedYieldPct: 94,
    actualYieldPct: 93.8,
    actualCost: 1910,
    timeTakenMinutes: 39,
    qualityScoreAvg: 4.5,
    passed: true,
    remarks: "Full-size trial #1 passed.",
    recordedBy: "Kitchen Head",
    recordedAt: "2026-11-30T10:00:00.000Z",
  },
  {
    id: "trl-6",
    recipeId: "rcp-13",
    versionId: "rcp-13-v1",
    versionNumber: 1,
    trialCode: "TRL-0006",
    trialSize: "Full-Size Batch",
    trialQty: 24,
    outputUnit: "NOS",
    expectedYieldPct: 94,
    actualYieldPct: 94.5,
    actualCost: 1895,
    timeTakenMinutes: 37,
    qualityScoreAvg: 4.6,
    passed: true,
    remarks: "Full-size trial #2 passed. Record 1 more full-size pass to promote.",
    recordedBy: "Kitchen Head",
    recordedAt: "2026-12-01T10:00:00.000Z",
  },
];

// Tomorrow's outlet demands (2026-12-03) — includes 1 item without an approved recipe!
const missingRecipeItem = catRef(30); // Coriander or another item without an Approved recipe
export const initialOutletDemands: OutletDemand[] = [
  { id: "dem-1", date: "2026-12-03", outlet: "Main Kitchen", outputItemId: bread.id, requestedQty: 300, unit: "NOS" },
  { id: "dem-2", date: "2026-12-03", outlet: "Banquet", outputItemId: bread.id, requestedQty: 250, unit: "NOS" },
  { id: "dem-3", date: "2026-12-03", outlet: "Outlet A", outputItemId: chicken.id, requestedQty: 20, unit: "kg" },
  { id: "dem-4", date: "2026-12-03", outlet: "Outlet B", outputItemId: jasmine.id, requestedQty: 25, unit: "kg" },
  { id: "dem-5", date: "2026-12-03", outlet: "Main Kitchen", outputItemId: croissant.id, requestedQty: 180, unit: "NOS" },
  { id: "dem-6", date: "2026-12-03", outlet: "Banquet", outputItemId: salmon.id, requestedQty: 40, unit: "NOS" },
  // Item without an approved recipe -> must display "Recipe Missing"
  { id: "dem-7", date: "2026-12-03", outlet: "Outlet A", outputItemId: missingRecipeItem.id, requestedQty: 15, unit: "kg" },
];

export const initialBatches: ProductionBatch[] = [
  {
    id: "bch-1",
    batchNumber: "BCH-2026-0101",
    recipeId: "rcp-2",
    versionId: "rcp-2-v1",
    versionNumber: 1,
    outlet: "Main Kitchen",
    plannedDate: "2026-12-01",
    plannedQty: 200,
    actualOutputQty: 198,
    outputUnit: "NOS",
    status: "Completed",
    ingredientUsages: [
      { ingredientId: "ing-2a", itemId: rice.id, standardQty: 12, actualQty: 12.2, unit: rice.baseUnit, unitCost: 118, actualUnitCost: 120, isSemiPrepared: true },
      { ingredientId: "ing-2b", itemId: ghee.id, standardQty: 0.5, actualQty: 0.5, unit: ghee.baseUnit, unitCost: 580, actualUnitCost: 580 },
    ],
    wastages: [{ id: "w-1", qty: 2, unit: "NOS", reason: "Edge sticking on tray #1", recordedAt: "2026-12-01T07:10:00.000Z" }],
    sopProgress: { currentStep: 3, completedStepIds: [], temperatures: {}, offlineMode: false },
    startTime: "2026-12-01T06:15:00.000Z",
    endTime: "2026-12-01T07:05:00.000Z",
    staffName: "Kitchen Floor",
    actualLabourMinutes: 38,
    standardCost: 1836,
    actualCost: 1898,
    inspections: [
      {
        id: "ins-1",
        batchId: "bch-1",
        inspectedBy: "Quality Staff",
        inspectedAt: "2026-12-01T07:15:00.000Z",
        taste: 5, salt: 4, spice: 3, texture: 5, colour: 5, aroma: 5,
        weightPerUnit: 0.06, coreTempC: 88, dispatchTempC: 69, overallScore: 4.5,
        decision: "Pass",
        remarks: "Soft, spongy texture; core temp within limit.",
      },
    ],
    createdAt: "2026-12-01T06:00:00.000Z",
  },
  {
    id: "bch-2",
    batchNumber: "BCH-2026-0102",
    recipeId: "rcp-7",
    versionId: "rcp-7-v1",
    versionNumber: 1,
    outlet: "Outlet A",
    plannedDate: "2026-12-02",
    plannedQty: 15,
    actualOutputQty: 14.2,
    outputUnit: "kg",
    status: "Awaiting Quality Check",
    ingredientUsages: [
      { ingredientId: "ing-7a", itemId: chicken.id, standardQty: 10, actualQty: 10.3, unit: chicken.baseUnit, unitCost: 290, actualUnitCost: 295 },
      { ingredientId: "ing-7b", itemId: cream.id, standardQty: 6, actualQty: 6, unit: cream.baseUnit, unitCost: 260, actualUnitCost: 260, isSemiPrepared: true },
      { ingredientId: "ing-7c", itemId: butter.id, standardQty: 1.2, actualQty: 1.2, unit: butter.baseUnit, unitCost: 520, actualUnitCost: 520 },
    ],
    wastages: [],
    sopProgress: { currentStep: 2, completedStepIds: [], temperatures: {}, offlineMode: false },
    startTime: "2026-12-02T09:00:00.000Z",
    endTime: "2026-12-02T10:05:00.000Z",
    staffName: "Kitchen Floor",
    actualLabourMinutes: 60,
    standardCost: 5409,
    actualCost: 5548,
    inspections: [],
    createdAt: "2026-12-02T08:45:00.000Z",
  },
  {
    id: "bch-3",
    batchNumber: "BCH-2026-0103",
    recipeId: "rcp-9",
    versionId: "rcp-9-v1",
    versionNumber: 1,
    outlet: "Main Kitchen",
    plannedDate: "2026-12-02",
    plannedQty: 120,
    actualOutputQty: 0,
    outputUnit: "NOS",
    status: "In Progress",
    ingredientUsages: [
      { ingredientId: "ing-9a", itemId: flour.id, standardQty: 6, actualQty: 6, unit: flour.baseUnit, unitCost: 46, actualUnitCost: 46 },
      { ingredientId: "ing-9b", itemId: butter.id, standardQty: 3.2, actualQty: 3.2, unit: butter.baseUnit, unitCost: 520, actualUnitCost: 520 },
      { ingredientId: "ing-9c", itemId: milk.id, standardQty: 2, actualQty: 2, unit: milk.baseUnit, unitCost: 64, actualUnitCost: 64 },
    ],
    wastages: [],
    sopProgress: { currentStep: 1, completedStepIds: [], temperatures: {}, offlineMode: false },
    startTime: "2026-12-02T07:30:00.000Z",
    staffName: "Kitchen Floor",
    actualLabourMinutes: 45,
    standardCost: 2668,
    actualCost: 2668,
    inspections: [],
    createdAt: "2026-12-02T07:15:00.000Z",
  },
  {
    id: "bch-4",
    batchNumber: "BCH-2026-0104",
    recipeId: "rcp-8",
    versionId: "rcp-8-v1",
    versionNumber: 1,
    outlet: "Banquet",
    plannedDate: "2026-12-02",
    plannedQty: 20,
    actualOutputQty: 0,
    outputUnit: "kg",
    status: "Ready",
    ingredientUsages: [
      { ingredientId: "ing-8a", itemId: rice.id, standardQty: 9, actualQty: 9, unit: rice.baseUnit, unitCost: 118, actualUnitCost: 118 },
      { ingredientId: "ing-8b", itemId: chicken.id, standardQty: 10, actualQty: 10, unit: chicken.baseUnit, unitCost: 290, actualUnitCost: 290 },
      { ingredientId: "ing-8c", itemId: ghee.id, standardQty: 1.5, actualQty: 1.5, unit: ghee.baseUnit, unitCost: 580, actualUnitCost: 580 },
      { ingredientId: "ing-8d", itemId: onions.id, standardQty: 3, actualQty: 3, unit: onions.baseUnit, unitCost: 45, actualUnitCost: 45 },
    ],
    wastages: [],
    sopProgress: { currentStep: 0, completedStepIds: [], temperatures: {}, offlineMode: false },
    actualLabourMinutes: 0,
    standardCost: 5557,
    actualCost: 5557,
    inspections: [],
    createdAt: "2026-12-02T08:00:00.000Z",
  },
  {
    id: "bch-5",
    batchNumber: "BCH-2026-0105",
    recipeId: "rcp-10",
    versionId: "rcp-10-v1",
    versionNumber: 1,
    outlet: "Outlet B",
    plannedDate: "2026-11-30",
    plannedQty: 30,
    actualOutputQty: 26,
    outputUnit: "NOS",
    status: "Rejected",
    ingredientUsages: [
      { ingredientId: "ing-10a", itemId: salmon.id, standardQty: 6, actualQty: 6.4, unit: salmon.baseUnit, unitCost: 1650, actualUnitCost: 1700 },
      { ingredientId: "ing-10b", itemId: oliveOil.id, standardQty: 0.5, actualQty: 0.5, unit: oliveOil.baseUnit, unitCost: 780, actualUnitCost: 780 },
    ],
    wastages: [{ id: "w-2", qty: 26, unit: "NOS", reason: "Rejected by Quality Staff — overcooked dry centre", recordedAt: "2026-11-30T19:30:00.000Z" }],
    sopProgress: { currentStep: 2, completedStepIds: [], temperatures: {}, offlineMode: false },
    startTime: "2026-11-30T18:30:00.000Z",
    endTime: "2026-11-30T19:10:00.000Z",
    staffName: "Kitchen Floor",
    actualLabourMinutes: 48,
    standardCost: 11268,
    actualCost: 11900,
    inspections: [
      {
        id: "ins-2",
        batchId: "bch-5",
        inspectedBy: "Quality Staff",
        inspectedAt: "2026-11-30T19:25:00.000Z",
        taste: 2, salt: 3, spice: 3, texture: 2, colour: 3, aroma: 3,
        weightPerUnit: 0.18, coreTempC: 74, dispatchTempC: 68, overallScore: 2.7,
        decision: "Reject",
        remarks: "Core temp exceeded 62°C spec; dry texture. Logged as wastage.",
      },
    ],
    createdAt: "2026-11-30T18:15:00.000Z",
  },
];

export const initialSemiPreparedBatches: SemiPreparedBatch[] = [
  {
    id: "spb-1",
    itemId: rice.id,
    recipeId: "rcp-1",
    batchNumber: "SPB-0001",
    preparedQty: 20,
    consumedQty: 12,
    unit: "kg",
    prepDate: "2026-12-01",
    expiryDate: "2026-12-03", // Near Expiry
    shelfLifeHours: 48,
    storageLocation: "Walk-in Chiller #1 · Rack B",
    consumptionLogs: [
      { id: "spl-1", batchNumberUsedIn: "BCH-2026-0101", qtyConsumed: 12, consumedAt: "2026-12-01T06:15:00.000Z", consumedBy: "Kitchen Floor" },
    ],
  },
  {
    id: "spb-2",
    itemId: rice.id,
    recipeId: "rcp-1",
    batchNumber: "SPB-0002",
    preparedQty: 20,
    consumedQty: 0,
    unit: "kg",
    prepDate: "2026-12-02",
    expiryDate: "2026-12-04", // Fresh
    shelfLifeHours: 48,
    storageLocation: "Walk-in Chiller #1 · Rack B",
    consumptionLogs: [],
  },
  {
    id: "spb-3",
    itemId: cream.id,
    recipeId: "rcp-6",
    batchNumber: "SPB-0003",
    preparedQty: 25,
    consumedQty: 6,
    unit: "kg",
    prepDate: "2026-12-01",
    expiryDate: "2026-12-04",
    shelfLifeHours: 72,
    storageLocation: "Main Cold Room · Shelf 2",
    consumptionLogs: [
      { id: "spl-2", batchNumberUsedIn: "BCH-2026-0102", qtyConsumed: 6, consumedAt: "2026-12-02T09:00:00.000Z", consumedBy: "Kitchen Floor" },
    ],
  },
  {
    id: "spb-4",
    itemId: milk.id,
    recipeId: "rcp-4",
    batchNumber: "SPB-0004",
    preparedQty: 8,
    consumedQty: 3,
    unit: "kg",
    prepDate: "2026-11-30",
    expiryDate: "2026-12-01", // Expired!
    shelfLifeHours: 24,
    storageLocation: "Breakfast Chiller #2",
    consumptionLogs: [],
  },
  {
    id: "spb-5",
    itemId: tomatoPaste.id,
    recipeId: "rcp-5",
    batchNumber: "SPB-0005",
    preparedQty: 10,
    consumedQty: 10, // Fully Consumed
    unit: "kg",
    prepDate: "2026-11-29",
    expiryDate: "2026-12-02",
    shelfLifeHours: 72,
    storageLocation: "Prep Chiller #1",
    consumptionLogs: [],
  },
];
