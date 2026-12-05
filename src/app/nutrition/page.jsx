'use client';

import React, { useEffect, useState } from 'react';
import { Apple, Calendar, Info, Salad } from 'lucide-react';
import api from '@/lib/clientApi';

export default function NutritionPage() {
  const [diet, setDiet] = useState('');
  const [allergies, setAllergies] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('daily');

  const fetchNutrition = async (dietVal = diet, allergyVal = allergies) => {
    setLoading(true);
    try {
      const params = {};
      if (dietVal) params.diet = dietVal;
      if (allergyVal) params.allergies = allergyVal;
      const res = await api.get('/health/nutrition', { params });
      setData(res.data);
      if (!dietVal && res.data.filtersApplied?.dietaryPreference) {
        setDiet(res.data.filtersApplied.dietaryPreference);
      }
      if (!allergyVal && res.data.filtersApplied?.excludedAllergens?.length) {
        setAllergies(res.data.filtersApplied.excludedAllergens.join(', '));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNutrition();
  }, []);

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    fetchNutrition(diet, allergies);
  };

  if (loading && !data) {
    return <div className="p-8 text-center text-neutral-500">Loading personalized nutrition guide...</div>;
  }

  const { recommendations, weeklyPlan, disclaimer } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-neutral-900">Daily Food & Nutrition Guide</h1>
          <p className="text-sm text-neutral-500">
            Balanced meals, calorie & macronutrient breakdown, and weekly planning tailored to your dietary preferences.
          </p>
        </div>

        <div className="flex bg-white border border-neutral-200 rounded-xl p-1 w-fit">
          <button
            onClick={() => setActiveTab('daily')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === 'daily' ? 'bg-black text-white' : 'text-neutral-600'
            }`}
          >
            Daily Meals & Fruits
          </button>
          <button
            onClick={() => setActiveTab('weekly')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === 'weekly' ? 'bg-black text-white' : 'text-neutral-600'
            }`}
          >
            Weekly Food Planner
          </button>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-neutral-100 border border-neutral-300 flex items-start gap-3">
        <Info className="w-5 h-5 text-black shrink-0 mt-0.5" />
        <p className="text-xs text-black leading-relaxed">{disclaimer}</p>
      </div>

      <form onSubmit={handleFilterSubmit} className="card-surface p-4 flex flex-col sm:flex-row gap-3 items-end">
        <div className="w-full sm:w-52">
          <label className="block text-xs font-semibold text-neutral-700 mb-1">Dietary Preference</label>
          <select
            value={diet || 'both'}
            onChange={(e) => setDiet(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
          >
            <option value="both">Vegetarian & Non-Veg</option>
            <option value="veg">Vegetarian Only</option>
            <option value="non-veg">Non-Vegetarian Included</option>
          </select>
        </div>
        <div className="flex-1 w-full">
          <label className="block text-xs font-semibold text-neutral-700 mb-1">
            Allergies to Exclude (comma-separated: e.g., peanuts, dairy, eggs, gluten, fish)
          </label>
          <input
            value={allergies}
            onChange={(e) => setAllergies(e.target.value)}
            placeholder="e.g., peanuts, dairy"
            className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
          />
        </div>
        <button type="submit" className="px-5 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-semibold shrink-0">
          Apply Preferences
        </button>
      </form>

      {activeTab === 'daily' ? (
        <div className="space-y-8">
          {[
            { title: 'Breakfast Recommendations', items: recommendations.breakfast },
            { title: 'Lunch Recommendations', items: recommendations.lunch },
            { title: 'Healthy Snacks', items: recommendations.snacks },
            { title: 'Dinner Recommendations', items: recommendations.dinner }
          ].map((section) => (
            <section key={section.title} className="space-y-3">
              <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
                <Salad className="w-5 h-5 text-black" />
                {section.title}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {section.items.map((meal) => (
                  <div key={meal.id} className="card-surface p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                            meal.dietType === 'veg'
                              ? 'bg-neutral-100 text-black border border-neutral-300'
                              : 'bg-neutral-100 text-black border border-neutral-300'
                          }`}
                        >
                          {meal.dietType === 'veg' ? 'Veg' : 'Non-Veg'}
                        </span>
                        <span className="text-xs font-bold text-black">{meal.calories} kcal</span>
                      </div>
                      <h3 className="mt-2 font-bold text-neutral-900 text-sm">{meal.name}</h3>
                      <p className="mt-1 text-xs text-neutral-600">{meal.benefits}</p>
                      <p className="mt-2 text-[11px] text-neutral-500">
                        <span className="font-semibold">Ingredients:</span> {meal.ingredients.join(', ')}
                      </p>
                    </div>
                    <div className="mt-3 pt-3 border-t border-neutral-100 grid grid-cols-3 gap-1 text-center text-[11px]">
                      <div className="bg-neutral-50 rounded-lg p-1.5">
                        <p className="font-bold text-neutral-800">{meal.protein}g</p>
                        <p className="text-neutral-400">Protein</p>
                      </div>
                      <div className="bg-neutral-50 rounded-lg p-1.5">
                        <p className="font-bold text-neutral-800">{meal.carbs}g</p>
                        <p className="text-neutral-400">Carbs</p>
                      </div>
                      <div className="bg-neutral-50 rounded-lg p-1.5">
                        <p className="font-bold text-neutral-800">{meal.fats}g</p>
                        <p className="text-neutral-400">Fats</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <Apple className="w-5 h-5 text-black" />
              Daily Fruits & Vegetables Spotlight
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {recommendations.fruitsAndVeggies.map((fv) => (
                <div key={fv.id} className="card-surface p-4 bg-neutral-50">
                  <span className="text-[10px] font-bold uppercase text-black">{fv.category}</span>
                  <h3 className="font-bold text-neutral-900 text-sm mt-1">{fv.name}</h3>
                  <p className="text-xs text-black font-semibold mt-1">{fv.serving} • {fv.calories} kcal</p>
                  <p className="text-xs text-neutral-600 mt-2">{fv.keyNutrients}</p>
                  <p className="text-[11px] text-black mt-2 font-medium">Tip: {fv.tip}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="card-surface overflow-hidden">
          <div className="p-4 border-b border-neutral-200 flex items-center gap-2 bg-neutral-50">
            <Calendar className="w-4 h-4 text-black" />
            <h2 className="font-bold text-sm text-neutral-900">7-Day Balanced Meal Planner</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 uppercase">
                <tr>
                  <th className="p-3.5">Day</th>
                  <th className="p-3.5">Breakfast</th>
                  <th className="p-3.5">Lunch</th>
                  <th className="p-3.5">Snack</th>
                  <th className="p-3.5">Dinner</th>
                  <th className="p-3.5 text-right">Daily Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {weeklyPlan.map((row) => (
                  <tr key={row.day} className="hover:bg-neutral-50/70">
                    <td className="p-3.5 font-bold text-neutral-900">{row.day}</td>
                    <td className="p-3.5">
                      <p className="font-semibold text-neutral-800">{row.breakfast.name}</p>
                      <p className="text-neutral-400">{row.breakfast.calories} kcal</p>
                    </td>
                    <td className="p-3.5">
                      <p className="font-semibold text-neutral-800">{row.lunch.name}</p>
                      <p className="text-neutral-400">{row.lunch.calories} kcal</p>
                    </td>
                    <td className="p-3.5">
                      <p className="font-semibold text-neutral-800">{row.snack.name}</p>
                      <p className="text-neutral-400">{row.snack.calories} kcal</p>
                    </td>
                    <td className="p-3.5">
                      <p className="font-semibold text-neutral-800">{row.dinner.name}</p>
                      <p className="text-neutral-400">{row.dinner.calories} kcal</p>
                    </td>
                    <td className="p-3.5 text-right font-extrabold text-black">{row.totalCalories} kcal</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
