import { Category, Item, SuggestedItem, MergeCandidate, PackFactorIssue, PurchaseType } from "@/types";

export const categories: Category[] = [
  {
    id: "cat-1",
    name: "Grains & Flour",
    order: 1,
    hidden: false,
    purchaseType: "Local",
    reorderLevel: 50,
    subCategories: [
      { id: "sub-1-1", name: "Rice", categoryId: "cat-1", order: 1, hidden: false },
      { id: "sub-1-2", name: "Wheat Flour", categoryId: "cat-1", order: 2, hidden: false },
      { id: "sub-1-3", name: "Pasta & Noodles", categoryId: "cat-1", order: 3, hidden: false },
      { id: "sub-1-4", name: "Pulses & Lentils", categoryId: "cat-1", order: 4, hidden: false },
    ],
  },
  {
    id: "cat-2",
    name: "Spices & Condiments",
    order: 2,
    hidden: false,
    purchaseType: "Local",
    reorderLevel: 20,
    subCategories: [
      { id: "sub-2-1", name: "Whole Spices", categoryId: "cat-2", order: 1, hidden: false },
      { id: "sub-2-2", name: "Ground Spices", categoryId: "cat-2", order: 2, hidden: false },
      { id: "sub-2-3", name: "Sauces & Pastes", categoryId: "cat-2", order: 3, hidden: false },
      { id: "sub-2-4", name: "Oils & Vinegars", categoryId: "cat-2", order: 4, hidden: false },
    ],
  },
  {
    id: "cat-3",
    name: "Dairy & Eggs",
    order: 3,
    hidden: false,
    purchaseType: "Local",
    reorderLevel: 30,
    subCategories: [
      { id: "sub-3-1", name: "Milk & Cream", categoryId: "cat-3", order: 1, hidden: false },
      { id: "sub-3-2", name: "Cheese", categoryId: "cat-3", order: 2, hidden: false },
      { id: "sub-3-3", name: "Butter & Ghee", categoryId: "cat-3", order: 3, hidden: false },
      { id: "sub-3-4", name: "Eggs", categoryId: "cat-3", order: 4, hidden: false },
    ],
  },
  {
    id: "cat-4",
    name: "Vegetables",
    order: 4,
    hidden: false,
    purchaseType: "Local",
    reorderLevel: 40,
    subCategories: [
      { id: "sub-4-1", name: "Leafy Greens", categoryId: "cat-4", order: 1, hidden: false },
      { id: "sub-4-2", name: "Root Vegetables", categoryId: "cat-4", order: 2, hidden: false },
      { id: "sub-4-3", name: "Fresh Herbs", categoryId: "cat-4", order: 3, hidden: false },
      { id: "sub-4-4", name: "Exotic Vegetables", categoryId: "cat-4", order: 4, hidden: false },
    ],
  },
  {
    id: "cat-5",
    name: "Fruits",
    order: 5,
    hidden: false,
    purchaseType: "Local",
    reorderLevel: 25,
    subCategories: [
      { id: "sub-5-1", name: "Citrus", categoryId: "cat-5", order: 1, hidden: false },
      { id: "sub-5-2", name: "Tropical", categoryId: "cat-5", order: 2, hidden: false },
      { id: "sub-5-3", name: "Berries", categoryId: "cat-5", order: 3, hidden: false },
      { id: "sub-5-4", name: "Dried Fruits", categoryId: "cat-5", order: 4, hidden: false },
    ],
  },
  {
    id: "cat-6",
    name: "Meat & Poultry",
    order: 6,
    hidden: false,
    purchaseType: "Contract",
    reorderLevel: 20,
    subCategories: [
      { id: "sub-6-1", name: "Beef", categoryId: "cat-6", order: 1, hidden: false },
      { id: "sub-6-2", name: "Chicken", categoryId: "cat-6", order: 2, hidden: false },
      { id: "sub-6-3", name: "Lamb", categoryId: "cat-6", order: 3, hidden: false },
      { id: "sub-6-4", name: "Processed Meats", categoryId: "cat-6", order: 4, hidden: false },
    ],
  },
  {
    id: "cat-7",
    name: "Seafood",
    order: 7,
    hidden: false,
    purchaseType: "Import",
    reorderLevel: 15,
    subCategories: [
      { id: "sub-7-1", name: "Fish", categoryId: "cat-7", order: 1, hidden: false },
      { id: "sub-7-2", name: "Shellfish", categoryId: "cat-7", order: 2, hidden: false },
      { id: "sub-7-3", name: "Frozen Seafood", categoryId: "cat-7", order: 3, hidden: false },
    ],
  },
  {
    id: "cat-8",
    name: "Beverages",
    order: 8,
    hidden: false,
    purchaseType: "Local",
    reorderLevel: 60,
    subCategories: [
      { id: "sub-8-1", name: "Soft Drinks", categoryId: "cat-8", order: 1, hidden: false },
      { id: "sub-8-2", name: "Juices", categoryId: "cat-8", order: 2, hidden: false },
      { id: "sub-8-3", name: "Water", categoryId: "cat-8", order: 3, hidden: false },
      { id: "sub-8-4", name: "Hot Beverages", categoryId: "cat-8", order: 4, hidden: false },
    ],
  },
  {
    id: "cat-9",
    name: "Bakery & Pastry",
    order: 9,
    hidden: false,
    purchaseType: "Local",
    reorderLevel: 30,
    subCategories: [
      { id: "sub-9-1", name: "Bread", categoryId: "cat-9", order: 1, hidden: false },
      { id: "sub-9-2", name: "Pastries", categoryId: "cat-9", order: 2, hidden: false },
      { id: "sub-9-3", name: "Baking Ingredients", categoryId: "cat-9", order: 3, hidden: false },
    ],
  },
  {
    id: "cat-10",
    name: "Frozen Foods",
    order: 10,
    hidden: false,
    purchaseType: "Import",
    reorderLevel: 25,
    subCategories: [
      { id: "sub-10-1", name: "Frozen Vegetables", categoryId: "cat-10", order: 1, hidden: false },
      { id: "sub-10-2", name: "Frozen Meals", categoryId: "cat-10", order: 2, hidden: false },
      { id: "sub-10-3", name: "Ice Cream", categoryId: "cat-10", order: 3, hidden: false },
    ],
  },
  {
    id: "cat-11",
    name: "Dry Goods & Canned",
    order: 11,
    hidden: false,
    purchaseType: "Local",
    reorderLevel: 40,
    subCategories: [
      { id: "sub-11-1", name: "Canned Vegetables", categoryId: "cat-11", order: 1, hidden: false },
      { id: "sub-11-2", name: "Canned Fruits", categoryId: "cat-11", order: 2, hidden: false },
      { id: "sub-11-3", name: "Canned Proteins", categoryId: "cat-11", order: 3, hidden: false },
      { id: "sub-11-4", name: "Dry Mixes", categoryId: "cat-11", order: 4, hidden: false },
    ],
  },
  {
    id: "cat-12",
    name: "Cleaning Supplies",
    order: 12,
    hidden: false,
    purchaseType: "Contract",
    reorderLevel: 50,
    subCategories: [
      { id: "sub-12-1", name: "Detergents", categoryId: "cat-12", order: 1, hidden: false },
      { id: "sub-12-2", name: "Disinfectants", categoryId: "cat-12", order: 2, hidden: false },
      { id: "sub-12-3", name: "Tools & Equipment", categoryId: "cat-12", order: 3, hidden: false },
    ],
  },
  {
    id: "cat-13",
    name: "Guest Amenities",
    order: 13,
    hidden: false,
    purchaseType: "Import",
    reorderLevel: 100,
    subCategories: [
      { id: "sub-13-1", name: "Toiletries", categoryId: "cat-13", order: 1, hidden: false },
      { id: "sub-13-2", name: "Linens", categoryId: "cat-13", order: 2, hidden: false },
      { id: "sub-13-3", name: "In-room Supplies", categoryId: "cat-13", order: 3, hidden: false },
    ],
  },
  {
    id: "cat-14",
    name: "Kitchen Equipment",
    order: 14,
    hidden: false,
    purchaseType: "Contract",
    reorderLevel: 10,
    subCategories: [
      { id: "sub-14-1", name: "Cookware", categoryId: "cat-14", order: 1, hidden: false },
      { id: "sub-14-2", name: "Utensils", categoryId: "cat-14", order: 2, hidden: false },
      { id: "sub-14-3", name: "Small Appliances", categoryId: "cat-14", order: 3, hidden: false },
    ],
  },
  {
    id: "cat-15",
    name: "Paper & Packaging",
    order: 15,
    hidden: false,
    purchaseType: "Local",
    reorderLevel: 80,
    subCategories: [
      { id: "sub-15-1", name: "Napkins & Towels", categoryId: "cat-15", order: 1, hidden: false },
      { id: "sub-15-2", name: "Takeaway Packaging", categoryId: "cat-15", order: 2, hidden: false },
      { id: "sub-15-3", name: "Labels & Bags", categoryId: "cat-15", order: 3, hidden: false },
    ],
  },
  {
    id: "cat-16",
    name: "Alcohol & Spirits",
    order: 16,
    hidden: false,
    purchaseType: "Import",
    reorderLevel: 20,
    subCategories: [
      { id: "sub-16-1", name: "Wine", categoryId: "cat-16", order: 1, hidden: false },
      { id: "sub-16-2", name: "Beer", categoryId: "cat-16", order: 2, hidden: false },
      { id: "sub-16-3", name: "Spirits", categoryId: "cat-16", order: 3, hidden: false },
    ],
  },
  {
    id: "cat-17",
    name: "Snacks & Confectionery",
    order: 17,
    hidden: false,
    purchaseType: "Local",
    reorderLevel: 40,
    subCategories: [
      { id: "sub-17-1", name: "Chips & Nuts", categoryId: "cat-17", order: 1, hidden: false },
      { id: "sub-17-2", name: "Chocolate & Sweets", categoryId: "cat-17", order: 2, hidden: false },
      { id: "sub-17-3", name: "Biscuits", categoryId: "cat-17", order: 3, hidden: false },
    ],
  },
  {
    id: "cat-18",
    name: "Miscellaneous",
    order: 18,
    hidden: false,
    purchaseType: "Local",
    reorderLevel: 15,
    subCategories: [
      { id: "sub-18-1", name: "Office Supplies", categoryId: "cat-18", order: 1, hidden: false },
      { id: "sub-18-2", name: "Maintenance", categoryId: "cat-18", order: 2, hidden: false },
      { id: "sub-18-3", name: "Other", categoryId: "cat-18", order: 3, hidden: false },
    ],
  },
];

const brands = ["Local Farm", "Premium Select", "Hotel Grade", "Bulk Value", "Organic Plus", "Chef's Choice", "Global Foods", "Fresh Daily"];
const vendors = ["Metro Foods", "Hotel Supplies Co", "Fresh Direct", "Global Imports", "Local Co-op", "Premium Distributors"];

function randomStock(): number {
  return Math.floor(Math.random() * 500) + 5;
}

function randomCost(): number {
  return Math.round((Math.random() * 80 + 2) * 100) / 100;
}

function generateTrend(): number[] {
  return Array.from({ length: 12 }, () => Math.floor(Math.random() * 100) + 10);
}

function createPacks(baseUnit: string, stock: number): Item["packs"] {
  const packCount = Math.floor(Math.random() * 3) + 1;
  const packs = [];
  let remainingShare = 100;
  for (let i = 0; i < packCount; i++) {
    const share = i === packCount - 1 ? remainingShare : Math.floor(Math.random() * (remainingShare - 10)) + 10;
    remainingShare -= share;
    packs.push({
      id: `pack-${Math.random().toString(36).slice(2, 9)}`,
      brand: brands[Math.floor(Math.random() * brands.length)],
      packSize: ["1kg", "500g", "2kg", "5kg", "10kg", "1L", "500ml", "Case of 12", "Box of 24"][Math.floor(Math.random() * 9)],
      unit: baseUnit,
      factor: [1, 0.5, 2, 5, 10][Math.floor(Math.random() * 5)],
      lastCost: randomCost(),
      stock: Math.floor(stock * (share / 100)),
      percentageShare: share,
      vendor: vendors[Math.floor(Math.random() * vendors.length)],
    });
  }
  return packs;
}

const itemTemplates: { name: string; cat: string; sub: string; unit: string; type: PurchaseType }[] = [
  { name: "Basmati Rice", cat: "cat-1", sub: "sub-1-1", unit: "kg", type: "Local" },
  { name: "Jasmine Rice", cat: "cat-1", sub: "sub-1-1", unit: "kg", type: "Import" },
  { name: "Brown Rice", cat: "cat-1", sub: "sub-1-1", unit: "kg", type: "Local" },
  { name: "All Purpose Flour", cat: "cat-1", sub: "sub-1-2", unit: "kg", type: "Local" },
  { name: "Whole Wheat Flour", cat: "cat-1", sub: "sub-1-2", unit: "kg", type: "Local" },
  { name: "Spaghetti", cat: "cat-1", sub: "sub-1-3", unit: "kg", type: "Import" },
  { name: "Penne Pasta", cat: "cat-1", sub: "sub-1-3", unit: "kg", type: "Import" },
  { name: "Red Lentils", cat: "cat-1", sub: "sub-1-4", unit: "kg", type: "Local" },
  { name: "Chickpeas", cat: "cat-1", sub: "sub-1-4", unit: "kg", type: "Local" },
  { name: "Black Pepper Whole", cat: "cat-2", sub: "sub-2-1", unit: "kg", type: "Import" },
  { name: "Cumin Seeds", cat: "cat-2", sub: "sub-2-1", unit: "kg", type: "Local" },
  { name: "Turmeric Powder", cat: "cat-2", sub: "sub-2-2", unit: "kg", type: "Local" },
  { name: "Chili Powder", cat: "cat-2", sub: "sub-2-2", unit: "kg", type: "Local" },
  { name: "Soy Sauce", cat: "cat-2", sub: "sub-2-3", unit: "L", type: "Import" },
  { name: "Tomato Paste", cat: "cat-2", sub: "sub-2-3", unit: "kg", type: "Local" },
  { name: "Olive Oil Extra Virgin", cat: "cat-2", sub: "sub-2-4", unit: "L", type: "Import" },
  { name: "Sunflower Oil", cat: "cat-2", sub: "sub-2-4", unit: "L", type: "Local" },
  { name: "Full Cream Milk", cat: "cat-3", sub: "sub-3-1", unit: "L", type: "Local" },
  { name: "Cooking Cream", cat: "cat-3", sub: "sub-3-1", unit: "L", type: "Local" },
  { name: "Cheddar Cheese", cat: "cat-3", sub: "sub-3-2", unit: "kg", type: "Import" },
  { name: "Mozzarella", cat: "cat-3", sub: "sub-3-2", unit: "kg", type: "Import" },
  { name: "Unsalted Butter", cat: "cat-3", sub: "sub-3-3", unit: "kg", type: "Local" },
  { name: "Ghee", cat: "cat-3", sub: "sub-3-3", unit: "kg", type: "Local" },
  { name: "Fresh Eggs (Tray)", cat: "cat-3", sub: "sub-3-4", unit: "pcs", type: "Local" },
  { name: "Spinach", cat: "cat-4", sub: "sub-4-1", unit: "kg", type: "Local" },
  { name: "Lettuce Iceberg", cat: "cat-4", sub: "sub-4-1", unit: "kg", type: "Local" },
  { name: "Potatoes", cat: "cat-4", sub: "sub-4-2", unit: "kg", type: "Local" },
  { name: "Onions", cat: "cat-4", sub: "sub-4-2", unit: "kg", type: "Local" },
  { name: "Carrots", cat: "cat-4", sub: "sub-4-2", unit: "kg", type: "Local" },
  { name: "Fresh Basil", cat: "cat-4", sub: "sub-4-3", unit: "bunch", type: "Local" },
  { name: "Coriander", cat: "cat-4", sub: "sub-4-3", unit: "bunch", type: "Local" },
  { name: "Avocado", cat: "cat-4", sub: "sub-4-4", unit: "pcs", type: "Import" },
  { name: "Lemons", cat: "cat-5", sub: "sub-5-1", unit: "kg", type: "Local" },
  { name: "Oranges", cat: "cat-5", sub: "sub-5-1", unit: "kg", type: "Local" },
  { name: "Bananas", cat: "cat-5", sub: "sub-5-2", unit: "kg", type: "Local" },
  { name: "Mangoes", cat: "cat-5", sub: "sub-5-2", unit: "kg", type: "Local" },
  { name: "Strawberries", cat: "cat-5", sub: "sub-5-3", unit: "kg", type: "Import" },
  { name: "Raisins", cat: "cat-5", sub: "sub-5-4", unit: "kg", type: "Import" },
  { name: "Beef Tenderloin", cat: "cat-6", sub: "sub-6-1", unit: "kg", type: "Contract" },
  { name: "Ground Beef", cat: "cat-6", sub: "sub-6-1", unit: "kg", type: "Contract" },
  { name: "Chicken Breast", cat: "cat-6", sub: "sub-6-2", unit: "kg", type: "Contract" },
  { name: "Whole Chicken", cat: "cat-6", sub: "sub-6-2", unit: "kg", type: "Contract" },
  { name: "Lamb Chops", cat: "cat-6", sub: "sub-6-3", unit: "kg", type: "Import" },
  { name: "Bacon", cat: "cat-6", sub: "sub-6-4", unit: "kg", type: "Import" },
  { name: "Salmon Fillet", cat: "cat-7", sub: "sub-7-1", unit: "kg", type: "Import" },
  { name: "Sea Bass", cat: "cat-7", sub: "sub-7-1", unit: "kg", type: "Import" },
  { name: "Shrimp", cat: "cat-7", sub: "sub-7-2", unit: "kg", type: "Import" },
  { name: "Frozen Fish Fillets", cat: "cat-7", sub: "sub-7-3", unit: "kg", type: "Import" },
  { name: "Cola Syrup", cat: "cat-8", sub: "sub-8-1", unit: "L", type: "Contract" },
  { name: "Orange Juice", cat: "cat-8", sub: "sub-8-2", unit: "L", type: "Local" },
  { name: "Mineral Water 500ml", cat: "cat-8", sub: "sub-8-3", unit: "pcs", type: "Local" },
  { name: "Coffee Beans", cat: "cat-8", sub: "sub-8-4", unit: "kg", type: "Import" },
  { name: "Tea Bags Assorted", cat: "cat-8", sub: "sub-8-4", unit: "box", type: "Import" },
  { name: "White Bread Loaf", cat: "cat-9", sub: "sub-9-1", unit: "pcs", type: "Local" },
  { name: "Croissants", cat: "cat-9", sub: "sub-9-2", unit: "pcs", type: "Local" },
  { name: "Baking Powder", cat: "cat-9", sub: "sub-9-3", unit: "kg", type: "Local" },
  { name: "Frozen Peas", cat: "cat-10", sub: "sub-10-1", unit: "kg", type: "Import" },
  { name: "Vanilla Ice Cream", cat: "cat-10", sub: "sub-10-3", unit: "L", type: "Local" },
  { name: "Canned Tomatoes", cat: "cat-11", sub: "sub-11-1", unit: "can", type: "Local" },
  { name: "Canned Tuna", cat: "cat-11", sub: "sub-11-3", unit: "can", type: "Import" },
  { name: "All Purpose Cleaner", cat: "cat-12", sub: "sub-12-1", unit: "L", type: "Contract" },
  { name: "Disinfectant Spray", cat: "cat-12", sub: "sub-12-2", unit: "L", type: "Contract" },
  { name: "Shampoo Mini", cat: "cat-13", sub: "sub-13-1", unit: "pcs", type: "Import" },
  { name: "Bath Towels", cat: "cat-13", sub: "sub-13-2", unit: "pcs", type: "Import" },
  { name: "Stainless Steel Pans", cat: "cat-14", sub: "sub-14-1", unit: "pcs", type: "Contract" },
  { name: "Dinner Napkins", cat: "cat-15", sub: "sub-15-1", unit: "pack", type: "Local" },
  { name: "Red Wine House", cat: "cat-16", sub: "sub-16-1", unit: "bottle", type: "Import" },
  { name: "Lager Beer", cat: "cat-16", sub: "sub-16-2", unit: "case", type: "Local" },
  { name: "Potato Chips", cat: "cat-17", sub: "sub-17-1", unit: "pack", type: "Local" },
  { name: "Dark Chocolate", cat: "cat-17", sub: "sub-17-2", unit: "kg", type: "Import" },
];

export const items: Item[] = itemTemplates.map((t, idx) => {
  const stock = randomStock();
  const packs = createPacks(t.unit, stock);
  const lastCost = packs[0]?.lastCost ?? randomCost();
  return {
    id: `item-${idx + 1}`,
    name: t.name,
    sku: `HP-${String(idx + 1).padStart(4, "0")}`,
    categoryId: t.cat,
    subCategoryId: t.sub,
    description: `High quality ${t.name.toLowerCase()} for hotel kitchen and F&B operations.`,
    baseUnit: t.unit,
    purchaseType: t.type,
    stock,
    reorderLevel: Math.floor(Math.random() * 30) + 10,
    lastCost,
    avgCost: Math.round(lastCost * 0.95 * 100) / 100,
    packs,
    vendors: [vendors[Math.floor(Math.random() * vendors.length)], vendors[Math.floor(Math.random() * vendors.length)]],
    consumptionTrend: generateTrend(),
    hidden: false,
    createdAt: new Date(Date.now() - Math.random() * 90 * 24 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date().toISOString(),
  };
});

// Add more items to reach ~80-100 for demo (enough to feel real)
const extraNames = [
  "Kosher Salt", "Sea Salt", "White Sugar", "Brown Sugar", "Honey", "Maple Syrup",
  "Garlic", "Ginger Fresh", "Green Chili", "Bell Peppers", "Tomatoes Fresh", "Cucumber",
  "Zucchini", "Eggplant", "Mushrooms Button", "Asparagus", "Broccoli", "Cauliflower",
  "Pineapple", "Watermelon", "Grapes", "Apples", "Pears", "Kiwi",
  "Turkey Breast", "Duck", "Pork Chops", "Sausages", "Ham",
  "Cod", "Tuna Fresh", "Mussels", "Calamari", "Crab",
  "Sparkling Water", "Energy Drink Syrup", "Hot Chocolate Mix", "Green Tea",
  "Baguette", "Focaccia", "Danish Pastries", "Muffins", "Yeast",
  "Frozen Corn", "Frozen Berries", "Pizza Bases",
  "Canned Corn", "Canned Beans", "Soup Base",
  "Floor Cleaner", "Glass Cleaner", "Mops", "Gloves Disposable",
  "Body Lotion Mini", "Soap Bars", "Toothbrush Kit", "Bathrobes",
  "Chef Knives", "Cutting Boards", "Mixing Bowls",
  "Paper Cups", "Aluminum Foil", "Cling Film", "Vacuum Bags",
  "White Wine House", "Champagne", "Whisky", "Vodka", "Gin",
  "Cashew Nuts", "Almonds", "Cookies Assorted", "Candy Bars",
];

extraNames.forEach((name, i) => {
  const catIdx = (i % 18) + 1;
  const cat = categories[catIdx - 1];
  const sub = cat.subCategories[i % cat.subCategories.length];
  const stock = randomStock();
  const unit = ["kg", "L", "pcs", "pack", "box"][i % 5];
  const packs = createPacks(unit, stock);
  items.push({
    id: `item-${items.length + 1}`,
    name,
    sku: `HP-${String(items.length + 1).padStart(4, "0")}`,
    categoryId: cat.id,
    subCategoryId: sub.id,
    description: `${name} for hotel operations.`,
    baseUnit: unit,
    purchaseType: (["Local", "Import", "Contract"] as PurchaseType[])[i % 3],
    stock,
    reorderLevel: Math.floor(Math.random() * 25) + 8,
    lastCost: packs[0]?.lastCost ?? randomCost(),
    avgCost: randomCost(),
    packs,
    vendors: [vendors[i % vendors.length]],
    consumptionTrend: generateTrend(),
    hidden: false,
    createdAt: new Date(Date.now() - Math.random() * 120 * 24 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date().toISOString(),
  });
});

export const suggestedItems: SuggestedItem[] = [
  { id: "sug-1", name: "Quinoa", suggestedCategory: "Grains & Flour", suggestedSubCategory: "Rice", reason: "Rising demand in healthy menus", status: "pending" },
  { id: "sug-2", name: "Oat Milk", suggestedCategory: "Dairy & Eggs", suggestedSubCategory: "Milk & Cream", reason: "Plant-based alternative requests", status: "pending" },
  { id: "sug-3", name: "Truffle Oil", suggestedCategory: "Spices & Condiments", suggestedSubCategory: "Oils & Vinegars", reason: "Premium dining upgrade", status: "pending" },
  { id: "sug-4", name: "Duck Fat", suggestedCategory: "Meat & Poultry", suggestedSubCategory: "Processed Meats", reason: "Chef special requests", status: "pending" },
  { id: "sug-5", name: "Matcha Powder", suggestedCategory: "Beverages", suggestedSubCategory: "Hot Beverages", reason: "New wellness beverages", status: "pending" },
  { id: "sug-6", name: "Sourdough Starter", suggestedCategory: "Bakery & Pastry", suggestedSubCategory: "Baking Ingredients", reason: "Artisan bread program", status: "pending" },
  { id: "sug-7", name: "Kimchi", suggestedCategory: "Dry Goods & Canned", suggestedSubCategory: "Canned Vegetables", reason: "Asian fusion menu", status: "pending" },
  { id: "sug-8", name: "Microgreens Mix", suggestedCategory: "Vegetables", suggestedSubCategory: "Fresh Herbs", reason: "Garnish upgrade", status: "pending" },
  { id: "sug-9", name: "Plant-based Burger Patty", suggestedCategory: "Meat & Poultry", suggestedSubCategory: "Processed Meats", reason: "Vegetarian options expansion", status: "pending" },
  { id: "sug-10", name: "Cold Brew Concentrate", suggestedCategory: "Beverages", suggestedSubCategory: "Hot Beverages", reason: "Cafe demand", status: "pending" },
  { id: "sug-11", name: "Edible Flowers", suggestedCategory: "Vegetables", suggestedSubCategory: "Exotic Vegetables", reason: "Plating enhancement", status: "pending" },
  { id: "sug-12", name: "Smoked Salmon", suggestedCategory: "Seafood", suggestedSubCategory: "Fish", reason: "Breakfast buffet upgrade", status: "pending" },
  { id: "sug-13", name: "Coconut Milk Canned", suggestedCategory: "Dry Goods & Canned", suggestedSubCategory: "Canned Vegetables", reason: "Curry and dessert use", status: "pending" },
  { id: "sug-14", name: "Gluten-Free Flour Blend", suggestedCategory: "Grains & Flour", suggestedSubCategory: "Wheat Flour", reason: "Allergy-friendly baking", status: "pending" },
  { id: "sug-15", name: "Prosecco", suggestedCategory: "Alcohol & Spirits", suggestedSubCategory: "Wine", reason: "Brunch and events", status: "pending" },
  // Generate more to approach 184 concept (demo with ~40)
  ...Array.from({ length: 30 }, (_, i) => ({
    id: `sug-${16 + i}`,
    name: `Suggested Item ${16 + i}`,
    suggestedCategory: categories[i % 18].name,
    suggestedSubCategory: categories[i % 18].subCategories[0].name,
    reason: "System detected frequent manual entries or vendor suggestions",
    status: "pending" as const,
  })),
];

export const mergeCandidates: MergeCandidate[] = [
  {
    id: "merge-1",
    itemA: items.find((i) => i.name === "Basmati Rice")!,
    itemB: { ...items.find((i) => i.name === "Jasmine Rice")!, name: "Basmati Rice Premium", id: "dup-1" },
    similarity: 0.87,
    reason: "Similar names and same category",
    status: "pending",
  },
  {
    id: "merge-2",
    itemA: items.find((i) => i.name === "Full Cream Milk")!,
    itemB: { ...items.find((i) => i.name === "Cooking Cream")!, name: "Full Cream Milk 1L", id: "dup-2" },
    similarity: 0.79,
    reason: "Overlapping stock units and vendors",
    status: "pending",
  },
  {
    id: "merge-3",
    itemA: items.find((i) => i.name === "Olive Oil Extra Virgin")!,
    itemB: { ...items.find((i) => i.name === "Sunflower Oil")!, name: "Olive Oil EV", id: "dup-3" },
    similarity: 0.72,
    reason: "Name similarity and oil category",
    status: "pending",
  },
  {
    id: "merge-4",
    itemA: items.find((i) => i.name === "Chicken Breast")!,
    itemB: { ...items.find((i) => i.name === "Whole Chicken")!, name: "Chicken Breast Fillet", id: "dup-4" },
    similarity: 0.81,
    reason: "Same protein type and overlapping packs",
    status: "pending",
  },
];

export const packFactorIssues: PackFactorIssue[] = [
  {
    id: "pf-1",
    itemId: items[0].id,
    itemName: items[0].name,
    currentUnits: ["kg", "g", "bag"],
    suggestedBaseUnit: "kg",
    status: "pending",
  },
  {
    id: "pf-2",
    itemId: items[10].id,
    itemName: items[10].name,
    currentUnits: ["L", "ml", "bottle"],
    suggestedBaseUnit: "L",
    status: "pending",
  },
  {
    id: "pf-3",
    itemId: items[20].id,
    itemName: items[20].name,
    currentUnits: ["pcs", "tray", "dozen"],
    suggestedBaseUnit: "pcs",
    status: "pending",
  },
  {
    id: "pf-4",
    itemId: items[5].id,
    itemName: items[5].name,
    currentUnits: ["kg", "pack", "case"],
    suggestedBaseUnit: "kg",
    status: "pending",
  },
];
