function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function sigmoid(z) {
  return 1 / (1 + Math.exp(-z));
}

function computeRowScore(row, routine) {
  const waterGoal = Math.max(1, Number(routine?.water_goal_glasses || 8));
  const walkGoal = Math.max(1, Number(routine?.walk_goal_minutes || 30));
  const sleepGoal = Math.max(1, Number(routine?.sleep_goal_hours || 8));

  const w = clamp((Number(row.water_glasses || 0) / waterGoal) * 100, 0, 100);
  const wk = clamp((Number(row.walk_minutes || 0) / walkGoal) * 100, 0, 100);
  const sl = clamp((Number(row.sleep_hours || 0) / sleepGoal) * 100, 0, 100);
  const medTotal = Number(row.medicines_total || 0);
  const medTaken = Number(row.medicines_taken || 0);
  const med = medTotal > 0 ? clamp((medTaken / medTotal) * 100, 0, 100) : 100;

  return Math.round((w + wk + sl + med) / 4);
}

/**
 * Fits a Ridge-regularized linear regression over recent daily logs + today's progress
 * to forecast tomorrow's expected Wellness Score and adherence trend.
 */
export function predictWellnessTrend({ routine, history = [] }) {
  const meds = routine?.medicine_reminders || [];
  const medsTaken = meds.filter((m) => m.takenToday).length;

  const series = history.map((row) => computeRowScore(row, routine));
  const todayScore = computeRowScore(
    {
      water_glasses: routine?.water_consumed || 0,
      walk_minutes: routine?.walk_completed_minutes || 0,
      sleep_hours: routine?.sleep_logged_hours || 0,
      medicines_taken: medsTaken,
      medicines_total: meds.length
    },
    routine
  );

  // Append today if history didn't already include today's exact latest score
  const points = series.length ? [...series.slice(0, -1), todayScore] : [todayScore];
  const n = points.length;

  if (n === 1) {
    return {
      todayScore,
      predictedTomorrowScore: clamp(Math.round(todayScore * 0.95 + 4), 0, 100),
      slopePerDay: 0,
      trendLabel: 'Steady',
      confidence: 62,
      sampleDays: 1
    };
  }

  const meanX = (n - 1) / 2;
  const meanY = points.reduce((s, y) => s + y, 0) / n;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - meanX;
    num += dx * (points[i] - meanY);
    den += dx * dx;
  }

  // L2 ridge shrinkage keeps small-sample predictions smooth
  const ridgePenalty = 0.35;
  const slope = num / (den + ridgePenalty);
  const intercept = meanY - slope * meanX;
  const rawForecast = intercept + slope * n;
  const predictedTomorrowScore = clamp(Math.round(rawForecast), 0, 100);

  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const pred = intercept + slope * i;
    ssRes += Math.pow(points[i] - pred, 2);
    ssTot += Math.pow(points[i] - meanY, 2);
  }
  const r2 = ssTot > 1 ? clamp(1 - ssRes / ssTot, 0, 1) : 0.7;
  const confidence = clamp(Math.round((0.5 + 0.45 * r2) * Math.min(1, n / 5) * 100), 55, 96);

  const slopePerDay = Number(slope.toFixed(1));
  const trendLabel = slopePerDay >= 1.5 ? 'Improving' : slopePerDay <= -1.5 ? 'Declining' : 'Steady';

  return {
    todayScore,
    predictedTomorrowScore,
    slopePerDay,
    trendLabel,
    confidence,
    sampleDays: n
  };
}

/**
 * Logistic-style weighted risk classifier for daily adherence drop-off.
 */
export function classifyHabitRisk({ routine, history = [] }) {
  const waterGoal = Math.max(1, Number(routine?.water_goal_glasses || 8));
  const walkGoal = Math.max(1, Number(routine?.walk_goal_minutes || 30));
  const sleepGoal = Math.max(1, Number(routine?.sleep_goal_hours || 8));
  const meds = routine?.medicine_reminders || [];
  const medsTaken = meds.filter((m) => m.takenToday).length;

  const waterDeficit = clamp(1 - Number(routine?.water_consumed || 0) / waterGoal, 0, 1);
  const walkDeficit = clamp(1 - Number(routine?.walk_completed_minutes || 0) / walkGoal, 0, 1);
  const sleepDeficit = clamp(1 - Number(routine?.sleep_logged_hours || 0) / sleepGoal, 0, 1);
  const medDeficit = meds.length > 0 ? clamp(1 - medsTaken / meds.length, 0, 1) : 0;

  const scores = history.map((r) => computeRowScore(r, routine));
  let stdDev = 0;
  if (scores.length > 1) {
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    stdDev = Math.sqrt(scores.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / scores.length) / 100;
  }

  // Logistic model weights emphasizing medication adherence & hydration
  const z =
    -1.35 +
    1.65 * medDeficit +
    1.15 * waterDeficit +
    0.95 * walkDeficit +
    0.85 * sleepDeficit +
    0.7 * stdDev;

  const riskProbability = Number(sigmoid(z).toFixed(2));
  const riskLevel = riskProbability >= 0.65 ? 'High' : riskProbability >= 0.38 ? 'Moderate' : 'Low';

  const deficits = [
    {
      area: 'Medication',
      deficit: medDeficit,
      advice: `Take your remaining ${Math.max(0, meds.length - medsTaken)} scheduled medicine dose(s) on time.`
    },
    {
      area: 'Hydration',
      deficit: waterDeficit,
      advice: `Drink ${Math.max(1, waterGoal - Number(routine?.water_consumed || 0))} more glass(es) of water today.`
    },
    {
      area: 'Walking',
      deficit: walkDeficit,
      advice: `Complete a gentle ${Math.max(10, walkGoal - Number(routine?.walk_completed_minutes || 0))}-minute walk.`
    },
    {
      area: 'Sleep',
      deficit: sleepDeficit,
      advice: `Aim for ${sleepGoal} hours of rest tonight starting at ${routine?.sleep_reminder_time || '22:00'}.`
    }
  ].sort((a, b) => b.deficit - a.deficit);

  const top = deficits[0];

  return {
    riskProbability,
    riskPercent: Math.round(riskProbability * 100),
    riskLevel,
    primaryFocus: top.area,
    recommendation: top.deficit > 0.05 ? top.advice : 'All core habits are on track today. Keep up your routine!'
  };
}

export function buildMlHealthInsights({ routine, history = [] }) {
  const forecast = predictWellnessTrend({ routine, history });
  const risk = classifyHabitRisk({ routine, history });
  const meds = routine?.medicine_reminders || [];
  const nextPendingMed = meds.find((m) => !m.takenToday);
  const optimalCallTime = nextPendingMed?.time || routine?.morning_reminder_time || '08:00';

  return {
    forecast,
    risk,
    optimalCallTime,
    summaryText: `Your current wellness score is ${forecast.todayScore} percent, and our ML trend model forecasts ${forecast.predictedTomorrowScore} percent tomorrow (${forecast.trendLabel}, ${forecast.confidence} percent confidence). Adherence risk is ${risk.riskLevel}. Priority tip: ${risk.recommendation}`
  };
}

// Lightweight TF-IDF + Cosine Similarity Intent Classifier for natural senior utterances
const INTENT_CORPUS = [
  { intent: 'voice_call', samples: ['call me with my daily routine', 'phone me my schedule', 'ring my phone and tell routine', 'give me a call with health details', 'call user and cut the call', 'start a phone call for routine'] },
  { intent: 'ml_insights', samples: ['predict my wellness score', 'what is my ml health forecast', 'show ai risk prediction', 'will my health improve tomorrow', 'machine learning health analysis', 'adherence risk score'] },
  { intent: 'emergency', samples: ['help me emergency chest pain', 'i fell down need ambulance', 'cannot breathe urgent doctor', 'trigger sos alert call 108'] },
  { intent: 'book_appointment', samples: ['book a doctor checkup', 'schedule a clinic visit', 'arrange nurse consultation', 'need appointment with doctor'] },
  { intent: 'order_medicine', samples: ['order vitamin d3 tablets', 'buy pain relief medicine', 'book paracetamol strips', 'add omega 3 to my cart'] },
  { intent: 'track_order', samples: ['where is my medicine order', 'track my delivery status', 'when will my package arrive'] },
  { intent: 'log_water', samples: ['i drank two glasses of water', 'log hydration glass', 'add water intake'] },
  { intent: 'log_walk', samples: ['i walked twenty minutes today', 'log morning walk exercise', 'completed steps'] },
  { intent: 'log_sleep', samples: ['i slept seven hours last night', 'log my sleep hours'] },
  { intent: 'add_medicine_reminder', samples: ['remind me to take metformin at 8 am', 'set daily pill alarm', 'schedule medicine reminder'] },
  { intent: 'mark_medicine_taken', samples: ['i took my morning tablet', 'finished today medicine dose', 'mark pill taken'] },
  { intent: 'health_summary', samples: ['how is my health routine today', 'read my daily schedule', 'check my wellness progress'] },
  { intent: 'nutrition_advice', samples: ['what should i eat for breakfast', 'suggest healthy meals today', 'daily diet nutrition plan'] }
];

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

const DF = new Map();
const DOC_VECTORS = INTENT_CORPUS.map((entry) => {
  const combinedTokens = entry.samples.flatMap(tokenize);
  const tf = new Map();
  for (const tok of combinedTokens) {
    tf.set(tok, (tf.get(tok) || 0) + 1);
  }
  for (const tok of tf.keys()) {
    DF.set(tok, (DF.get(tok) || 0) + 1);
  }
  return { intent: entry.intent, tf };
});

function toTfIdfVector(tfMap) {
  const N = DOC_VECTORS.length;
  const vec = new Map();
  let normSq = 0;
  for (const [tok, count] of tfMap.entries()) {
    const idf = Math.log((N + 1) / ((DF.get(tok) || 0) + 1)) + 1;
    const w = count * idf;
    vec.set(tok, w);
    normSq += w * w;
  }
  return { vec, norm: Math.sqrt(normSq) || 1 };
}

const INDEXED_INTENTS = DOC_VECTORS.map((d) => ({
  intent: d.intent,
  ...toTfIdfVector(d.tf)
}));

export function classifyIntentTfIdf(text) {
  const tokens = tokenize(text);
  if (!tokens.length) return { intent: 'unknown', confidence: 0 };

  const queryTf = new Map();
  for (const tok of tokens) {
    queryTf.set(tok, (queryTf.get(tok) || 0) + 1);
  }
  const queryVec = toTfIdfVector(queryTf);

  let bestIntent = 'unknown';
  let bestScore = 0;
  for (const doc of INDEXED_INTENTS) {
    let dot = 0;
    for (const [tok, w] of queryVec.vec.entries()) {
      const dw = doc.vec.get(tok);
      if (dw) dot += w * dw;
    }
    const sim = dot / (queryVec.norm * doc.norm);
    if (sim > bestScore) {
      bestScore = sim;
      bestIntent = doc.intent;
    }
  }

  return {
    intent: bestScore >= 0.18 ? bestIntent : 'unknown',
    confidence: Number(bestScore.toFixed(3))
  };
}
