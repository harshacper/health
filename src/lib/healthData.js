export const DAILY_HEALTH_TIPS = [
  {
    id: 'tip-1',
    category: 'Hydration',
    title: 'Morning Hydration Boost',
    message: 'Good morning! Start your day with a glass of water before coffee or breakfast to rehydrate after sleep.'
  },
  {
    id: 'tip-2',
    category: 'Medication',
    title: 'Stay Consistent with Prescriptions',
    message: 'Remember to take your prescribed medicine on schedule. Use a daily pill organizer or timed alerts.'
  },
  {
    id: 'tip-3',
    category: 'Nutrition',
    title: 'Colorful Plate Principle',
    message: "Today's recommendation: Eat fresh fruits and vegetables across 3+ colors for fiber, vitamins, and antioxidants."
  },
  {
    id: 'tip-4',
    category: 'Activity',
    title: 'Daily Brisk Movement',
    message: 'Walk for 30 minutes to maintain an active lifestyle, support cardiovascular health, and boost afternoon energy.'
  },
  {
    id: 'tip-5',
    category: 'Sleep',
    title: 'Restorative Sleep Window',
    message: 'Remember to get 7–9 hours of sleep. Dim screens 45 minutes before your scheduled bedtime.'
  },
  {
    id: 'tip-6',
    category: 'Mindfulness',
    title: 'Posture & Eye Reset',
    message: 'Every 60 minutes of screen work, stand up, stretch your shoulders, and look 20 feet away for 20 seconds.'
  }
];

export const NUTRITION_DISCLAIMER =
  'General Nutrition & Wellness Guidance: These meal suggestions and calorie estimates are for general informational and wellness purposes only and do not constitute medical advice, diagnosis, or a clinical treatment plan. Please consult a qualified physician or registered dietitian for personalized medical nutrition therapy.';

export const MEAL_CATALOG = {
  breakfast: [
    {
      id: 'bf-1',
      name: 'Oats & Berry Chia Bowl',
      dietType: 'veg',
      calories: 340,
      protein: 12,
      carbs: 54,
      fats: 9,
      fiber: 10,
      allergens: ['oats'],
      ingredients: ['Rolled oats', 'Blueberries', 'Strawberries', 'Chia seeds', 'Almond milk'],
      benefits: 'Slow-release complex carbs and soluble fiber for steady morning energy.'
    },
    {
      id: 'bf-2',
      name: 'Moong Dal Chilla with Mint Chutney',
      dietType: 'veg',
      calories: 310,
      protein: 16,
      carbs: 40,
      fats: 8,
      fiber: 7,
      allergens: [],
      ingredients: ['Split green gram', 'Spinach', 'Ginger', 'Fresh mint', 'Cumin'],
      benefits: 'High plant protein, iron-rich, gentle on digestion.'
    },
    {
      id: 'bf-3',
      name: 'Vegetable Omelette & Whole Wheat Toast',
      dietType: 'non-veg',
      calories: 380,
      protein: 22,
      carbs: 28,
      fats: 18,
      fiber: 5,
      allergens: ['eggs', 'gluten'],
      ingredients: ['2 Eggs', 'Bell peppers', 'Spinach', 'Tomatoes', 'Whole grain bread'],
      benefits: 'Complete protein and B-vitamins to support muscle maintenance.'
    },
    {
      id: 'bf-4',
      name: 'Greek Yogurt Parfait with Walnuts',
      dietType: 'veg',
      calories: 295,
      protein: 17,
      carbs: 26,
      fats: 13,
      fiber: 4,
      allergens: ['dairy', 'nuts'],
      ingredients: ['Unsweetened Greek yogurt', 'Walnuts', 'Kiwi', 'Honey drizzle'],
      benefits: 'Probiotics for gut balance plus omega-3 fatty acids.'
    }
  ],
  lunch: [
    {
      id: 'ln-1',
      name: 'Quinoa, Chickpea & Roasted Veggie Bowl',
      dietType: 'veg',
      calories: 490,
      protein: 19,
      carbs: 66,
      fats: 15,
      fiber: 13,
      allergens: ['sesame'],
      ingredients: ['Quinoa', 'Chickpeas', 'Broccoli', 'Sweet potato', 'Tahini-lemon dressing'],
      benefits: 'Balanced plant protein and micronutrients for sustained afternoon focus.'
    },
    {
      id: 'ln-2',
      name: 'Grilled Herb Chicken & Brown Rice Plate',
      dietType: 'non-veg',
      calories: 540,
      protein: 38,
      carbs: 52,
      fats: 16,
      fiber: 6,
      allergens: [],
      ingredients: ['Chicken breast', 'Brown rice', 'Steamed green beans', 'Carrots', 'Olive oil'],
      benefits: 'Lean high-quality protein paired with whole grains.'
    },
    {
      id: 'ln-3',
      name: 'Palak Paneer, 2 Phulkas & Cucumber Salad',
      dietType: 'veg',
      calories: 510,
      protein: 21,
      carbs: 54,
      fats: 21,
      fiber: 8,
      allergens: ['dairy', 'gluten'],
      ingredients: ['Spinach puree', 'Cottage cheese', 'Whole wheat roti', 'Cucumber', 'Lemon'],
      benefits: 'Calcium, folate, and iron in a comforting balanced meal.'
    },
    {
      id: 'ln-4',
      name: 'Baked Salmon with Quinoa & Asparagus',
      dietType: 'non-veg',
      calories: 560,
      protein: 36,
      carbs: 40,
      fats: 26,
      fiber: 7,
      allergens: ['fish'],
      ingredients: ['Atlantic salmon', 'Tri-color quinoa', 'Asparagus', 'Garlic', 'Lemon'],
      benefits: 'Rich in EPA/DHA omega-3 fatty acids for heart and brain wellness.'
    }
  ],
  snacks: [
    {
      id: 'sn-1',
      name: 'Roasted Makhana & Mixed Seeds',
      dietType: 'veg',
      calories: 150,
      protein: 5,
      carbs: 20,
      fats: 6,
      fiber: 3,
      allergens: [],
      ingredients: ['Fox nuts', 'Pumpkin seeds', 'Turmeric', 'Rock salt'],
      benefits: 'Light, crunchy, low-glycemic afternoon snack.'
    },
    {
      id: 'sn-2',
      name: 'Apple Slices with Peanut Butter',
      dietType: 'veg',
      calories: 210,
      protein: 7,
      carbs: 24,
      fats: 10,
      fiber: 5,
      allergens: ['peanuts'],
      ingredients: ['Crisp red apple', 'Natural unsweetened peanut butter', 'Cinnamon'],
      benefits: 'Combines natural fruit pectin with satiating healthy fats.'
    },
    {
      id: 'sn-3',
      name: 'Sprouted Moong & Pomegranate Chaat',
      dietType: 'veg',
      calories: 175,
      protein: 11,
      carbs: 28,
      fats: 2,
      fiber: 7,
      allergens: [],
      ingredients: ['Steamed moong sprouts', 'Pomegranate seeds', 'Onion', 'Coriander', 'Lime'],
      benefits: 'Enzyme-rich, refreshing, and packed with vitamin C.'
    },
    {
      id: 'sn-4',
      name: 'Boiled Egg & Avocado Toast Bite',
      dietType: 'non-veg',
      calories: 230,
      protein: 11,
      carbs: 15,
      fats: 14,
      fiber: 5,
      allergens: ['eggs', 'gluten'],
      ingredients: ['1 Boiled egg', 'Mashed avocado', 'Multigrain cracker', 'Black pepper'],
      benefits: 'Healthy monounsaturated fats and protein.'
    }
  ],
  dinner: [
    {
      id: 'dn-1',
      name: 'Lentil Vegetable Soup & Garlic Herb Toast',
      dietType: 'veg',
      calories: 390,
      protein: 18,
      carbs: 56,
      fats: 9,
      fiber: 14,
      allergens: ['gluten'],
      ingredients: ['Red lentils', 'Carrots', 'Celery', 'Spinach', 'Whole wheat toast'],
      benefits: 'Warm, light, and fiber-rich for restful nighttime digestion.'
    },
    {
      id: 'dn-2',
      name: 'Grilled Tofu & Stir-Fried Broccoli Greens',
      dietType: 'veg',
      calories: 370,
      protein: 23,
      carbs: 28,
      fats: 17,
      fiber: 7,
      allergens: ['soy', 'sesame'],
      ingredients: ['Firm tofu', 'Broccoli', 'Bok choy', 'Ginger', 'Sesame oil'],
      benefits: 'Low-carb evening option rich in plant protein.'
    },
    {
      id: 'dn-3',
      name: 'Herb Grilled Fish with Steamed Zucchini',
      dietType: 'non-veg',
      calories: 410,
      protein: 34,
      carbs: 18,
      fats: 21,
      fiber: 5,
      allergens: ['fish'],
      ingredients: ['White fish fillet', 'Zucchini', 'Cherry tomatoes', 'Olive oil', 'Rosemary'],
      benefits: 'Easy-to-digest lean protein ideal for light dinners.'
    },
    {
      id: 'dn-4',
      name: 'Khichdi with Roasted Bottle Gourd & Curd',
      dietType: 'veg',
      calories: 420,
      protein: 15,
      carbs: 64,
      fats: 10,
      fiber: 8,
      allergens: ['dairy'],
      ingredients: ['Rice', 'Yellow moong dal', 'Ghee (1 tsp)', 'Bottle gourd', 'Plain curd'],
      benefits: 'Classic soothing meal supporting gut comfort.'
    }
  ],
  fruitsAndVeggies: [
    {
      id: 'fv-1',
      name: 'Blueberries & Pomegranate',
      category: 'Antioxidant Fruits',
      serving: '1 cup (150g)',
      calories: 95,
      keyNutrients: 'Vitamin C, Anthocyanins, Potassium, Dietary Fiber',
      tip: 'Add to morning oats or afternoon yogurt.'
    },
    {
      id: 'fv-2',
      name: 'Spinach, Kale & Broccoli',
      category: 'Cruciferous & Leafy Greens',
      serving: '2 cups raw / 1 cup steamed',
      calories: 55,
      keyNutrients: 'Folate, Vitamin K, Iron, Magnesium',
      tip: 'Lightly steam with lemon juice to enhance iron absorption.'
    },
    {
      id: 'fv-3',
      name: 'Papaya & Kiwi',
      category: 'Digestive Fruits',
      serving: '1 medium bowl (160g)',
      calories: 80,
      keyNutrients: 'Vitamin C, Vitamin A, Papain & Actinidin enzymes',
      tip: 'Enjoy mid-morning between breakfast and lunch.'
    },
    {
      id: 'fv-4',
      name: 'Bell Peppers, Carrots & Beets',
      category: 'Colorful Root & Vine Veggies',
      serving: '1.5 cups sliced',
      calories: 70,
      keyNutrients: 'Beta-carotene, Nitrates, Vitamin B6, Fiber',
      tip: 'Roast with olive oil or pair raw sticks with hummus.'
    }
  ]
};

export const WEEKLY_PLANNER_DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday'
];

export function buildPersonalizedNutrition({ dietaryPreference = 'both', allergies = '' }) {
  const allergyTerms = allergies
    .toLowerCase()
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const filterList = (items) =>
    items.filter((item) => {
      if (dietaryPreference === 'veg' && item.dietType !== 'veg') return false;
      if (dietaryPreference === 'non-veg') {
        // Non-veg preference still allows vegetarian meals, or prioritize non-veg first
      }
      if (allergyTerms.length > 0 && Array.isArray(item.allergens)) {
        const conflict = item.allergens.some((a) =>
          allergyTerms.some((term) => a.toLowerCase().includes(term) || term.includes(a.toLowerCase()))
        );
        if (conflict) return false;
      }
      return true;
    });

  const breakfast = filterList(MEAL_CATALOG.breakfast);
  const lunch = filterList(MEAL_CATALOG.lunch);
  const snacks = filterList(MEAL_CATALOG.snacks);
  const dinner = filterList(MEAL_CATALOG.dinner);

  const pick = (arr, fallback, idx) => {
    const source = arr.length > 0 ? arr : fallback;
    return source[idx % source.length];
  };

  const weeklyPlan = WEEKLY_PLANNER_DAYS.map((day, idx) => {
    const b = pick(breakfast, MEAL_CATALOG.breakfast, idx);
    const l = pick(lunch, MEAL_CATALOG.lunch, idx);
    const s = pick(snacks, MEAL_CATALOG.snacks, idx);
    const d = pick(dinner, MEAL_CATALOG.dinner, idx);
    return {
      day,
      breakfast: b,
      lunch: l,
      snack: s,
      dinner: d,
      totalCalories: b.calories + l.calories + s.calories + d.calories
    };
  });

  return {
    disclaimer: NUTRITION_DISCLAIMER,
    filtersApplied: {
      dietaryPreference,
      excludedAllergens: allergyTerms
    },
    recommendations: {
      breakfast: breakfast.length ? breakfast : MEAL_CATALOG.breakfast,
      lunch: lunch.length ? lunch : MEAL_CATALOG.lunch,
      snacks: snacks.length ? snacks : MEAL_CATALOG.snacks,
      dinner: dinner.length ? dinner : MEAL_CATALOG.dinner,
      fruitsAndVeggies: MEAL_CATALOG.fruitsAndVeggies
    },
    weeklyPlan
  };
}
