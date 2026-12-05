import { classifyIntentTfIdf } from './healthMl.js';

const NUMBER_WORDS = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fortyfive: 45,
  sixty: 60
};

export function extractNumber(text, fallback = 1) {
  const digitMatch = text.match(/\b(\d+(?:\.\d+)?)\b/);
  if (digitMatch) return Number(digitMatch[1]);
  const lowered = text.toLowerCase();
  for (const [word, val] of Object.entries(NUMBER_WORDS)) {
    if (new RegExp(`\\b${word}\\b`).test(lowered)) return val;
  }
  return fallback;
}

export function extractTimeHHMM(text) {
  const match = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?|am|pm|o'clock)?\b/i);
  if (!match) {
    if (/\bmorning\b/i.test(text)) return '08:00';
    if (/\bafternoon|lunch\b/i.test(text)) return '13:00';
    if (/\bevening\b/i.test(text)) return '18:00';
    if (/\bnight|bedtime|sleep\b/i.test(text)) return '22:00';
    return null;
  }
  let hours = Number(match[1]);
  const mins = Number(match[2] || 0);
  const meridiem = (match[3] || '').replace(/\./g, '').toLowerCase();
  if (hours > 23 || mins > 59) return null;
  if (meridiem === 'pm' && hours < 12) hours += 12;
  if (meridiem === 'am' && hours === 12) hours = 0;
  if (!meridiem && /\b(night|evening|dinner)\b/i.test(text) && hours >= 1 && hours <= 11) {
    hours += 12;
  }
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function extractMedicineQuery(text) {
  const cleaned = text
    .toLowerCase()
    .replace(/\b(please|can you|could you|i want to|i need to|i would like to|i need|i want|for me|my|the|a|an|some|to cart|into cart|in cart|cart|order|book|buy|add|get|find|search|price of|price|medicine|medicines|tablet|tablets|pill|pills|capsule|capsules)\b/g, ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned;
}

function extractReminderSubject(text) {
  const stripped = text
    .replace(/\b(please|can you|set a|set|add a|add|create a|create|remind me to take|remind me to|remind me|reminder to take|reminder to|reminder for|reminder|daily|every day|everyday|alarm|at \d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)?|in the morning|in the evening|at night|for)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped;
}

/**
 * Matches senior-friendly spoken or typed phrases to concrete VitalCare intents.
 */
export function parseVoiceCommand(rawText) {
  const text = String(rawText || '').trim();
  const lower = text.toLowerCase();

  if (!text) {
    return { intent: 'empty', text };
  }

  // 1. Emergency / SOS (highest priority)
  if (
    /\b(sos|emergency|ambulance|heart attack|stroke|chest pain|can'?t breathe|cannot breathe|trouble breathing|breathless|faint|fainted|unconscious|fell down|fallen|severe bleeding|bleeding|help me|urgent help|call 108|call 112|108|112)\b/i.test(lower) ||
    /(आपात|मदद|सांस|सीने में दर्द|बेहोश|ತುರ್ತು|ಸಹಾಯ|ಎದೆನೋವು)/.test(text)
  ) {
    return { intent: 'emergency', text };
  }

  // 1b. AI Routine Voice Call ("call me with my routine", "phone me my schedule", "ring me")
  if (
    (/\b(call|phone|ring|dial)\b/i.test(lower) && /\b(me|my|routine|schedule|health|medicine|daily|user|tell|cut)\b/i.test(lower)) &&
    !/\b(support|108|112|100|181)\b/i.test(lower)
  ) {
    return { intent: 'voice_call', text, mlConfidence: 0.96 };
  }

  // 1c. ML Health Prediction & Risk Insights
  if (/\b(ml|machine learning|predict|prediction|forecast|risk|trend|ai analysis|tomorrow score)\b/i.test(lower)) {
    return { intent: 'ml_insights', text, mlConfidence: 0.95 };
  }

  // 2. Book appointment / doctor / nurse / support
  if (
    /\b(doctor|appointment|checkup|check-up|check up|consultation|nurse|clinic|telehealth|callback|support)\b/i.test(lower) &&
    /\b(book|schedule|request|need|want|arrange|call|see|visit|talk|get|make|fix)\b/i.test(lower)
  ) {
    return {
      intent: 'book_appointment',
      text,
      preferredTime: extractTimeHHMM(text)
    };
  }
  if (/^\s*(book|schedule)\s+(a\s+)?(doctor|appointment|checkup)/i.test(lower)) {
    return {
      intent: 'book_appointment',
      text,
      preferredTime: extractTimeHHMM(text)
    };
  }

  // 3. Track order
  if (/\b(track|where|status|check)\b/i.test(lower) && /\b(order|delivery|parcel|package)\b/i.test(lower)) {
    return { intent: 'track_order', text };
  }

  // 4. Mark medicine taken
  if (/\b(took|taken|finished|had)\b/i.test(lower) && /\b(medicine|medicines|tablet|tablets|pill|pills|dose|vitamin|capsule)\b/i.test(lower)) {
    return { intent: 'mark_medicine_taken', text };
  }

  // 5. Log water
  if (/\b(water|glass|glasses|hydration|hydrated|pani|neeru)\b/i.test(lower) || /(पानी|ನೀರು)/.test(text)) {
    const isGoal = /\b(goal|target)\b/i.test(lower);
    const amount = extractNumber(lower, 1);
    return { intent: isGoal ? 'set_water_goal' : 'log_water', text, amount };
  }

  // 6. Log walk / exercise
  if (/\b(walk|walked|walking|steps|exercise|yoga)\b/i.test(lower) && !/\b(open|go to)\b/i.test(lower)) {
    const isGoal = /\b(goal|target|set)\b/i.test(lower) && !/\bwalked\b/i.test(lower);
    const minutes = extractNumber(lower, 15);
    return { intent: isGoal ? 'set_walk_goal' : 'log_walk', text, minutes };
  }

  // 7. Sleep log or sleep reminder
  if (/\b(sleep|slept|bedtime|nap)\b/i.test(lower)) {
    const time = extractTimeHHMM(text);
    if (/\b(remind|reminder|set|time|alarm|at)\b/i.test(lower) && time) {
      return { intent: 'set_sleep_time', text, time };
    }
    const hours = extractNumber(lower, 7);
    return { intent: 'log_sleep', text, hours };
  }

  // 8. Set reminder / routine
  if (
    /\b(remind|reminder|alarm)\b/i.test(lower) ||
    (/\b(set|schedule|add)\b/i.test(lower) && /\b(routine|morning|evening|medicine|tablet|pill|digest|sms|time)\b/i.test(lower))
  ) {
    const time = extractTimeHHMM(text) || '08:30';
    if (/\b(morning)\b/i.test(lower) && !/\b(medicine|tablet|pill|take)\b/i.test(lower)) {
      return { intent: 'set_morning_time', text, time };
    }
    if (/\b(exercise|walk)\b/i.test(lower)) {
      return { intent: 'set_exercise_time', text, time };
    }
    const medName = extractReminderSubject(text) || 'Daily Medicine';
    return { intent: 'add_medicine_reminder', text, medName, time };
  }

  // 9. Order / book / find medicine
  if (
    /\b(order|book|buy|add|cart|medicine|medicines|tablet|pill|capsule|syrup|inhaler|vitamin|paracetamol|dolo|omega|metformin|aspirin|calcium|omeprazole|azithromycin|cetirizine)\b/i.test(lower) &&
    !/\b(check|how|what|status|my routine|health)\b/i.test(lower)
  ) {
    const query = extractMedicineQuery(text);
    const quantity = Math.max(1, Math.min(10, Math.round(extractNumber(lower, 1))));
    return { intent: 'order_medicine', text, query, quantity };
  }

  // 10. Food & nutrition advice
  if (/\b(eat|food|meal|meals|breakfast|lunch|dinner|snack|diet|nutrition|hungry)\b/i.test(lower)) {
    return { intent: 'nutrition_advice', text };
  }

  // 11. Today's routine / health summary
  if (/\b(routine|health|progress|score|status|summary|today|check|how am i)\b/i.test(lower)) {
    return { intent: 'health_summary', text };
  }

  // 12. Page navigation
  if (/\b(open|go to|show|take me to)\b/i.test(lower)) {
    const routeMap = [
      { keys: /\b(hormone|thyroid|pcos|screening)\b/i, path: '/hormoneher.html', label: 'HormoneHer Screening' },
      { keys: /\b(dashboard|home)\b/i, path: '/dashboard', label: 'Health Dashboard' },
      { keys: /\b(routine|reminder|sms)\b/i, path: '/routine', label: 'Daily Routine' },
      { keys: /\b(nutrition|food|diet|meal)\b/i, path: '/nutrition', label: 'Nutrition Guide' },
      { keys: /\b(store|shop|medicine|pharmacy)\b/i, path: '/store', label: 'Medicine Store' },
      { keys: /\b(cart)\b/i, path: '/cart', label: 'Shopping Cart' },
      { keys: /\b(checkout)\b/i, path: '/checkout', label: 'Checkout' },
      { keys: /\b(order|orders|track)\b/i, path: '/orders', label: 'Order Tracking' },
      { keys: /\b(profile|account)\b/i, path: '/profile', label: 'Profile' },
      { keys: /\b(support|help)\b/i, path: '/support', label: 'Support' }
    ];
    const matched = routeMap.find((r) => r.keys.test(lower));
    if (matched) {
      return { intent: 'navigate', text, path: matched.path, label: matched.label };
    }
  }

  // Fallback to TF-IDF Cosine Similarity ML Intent Classifier for natural paraphrases
  const mlMatch = classifyIntentTfIdf(text);
  if (mlMatch.intent !== 'unknown') {
    if (mlMatch.intent === 'log_water') return { intent: 'log_water', text, amount: extractNumber(lower, 1), mlConfidence: mlMatch.confidence };
    if (mlMatch.intent === 'log_walk') return { intent: 'log_walk', text, minutes: extractNumber(lower, 15), mlConfidence: mlMatch.confidence };
    if (mlMatch.intent === 'log_sleep') return { intent: 'log_sleep', text, hours: extractNumber(lower, 7), mlConfidence: mlMatch.confidence };
    if (mlMatch.intent === 'order_medicine') {
      return { intent: 'order_medicine', text, query: extractMedicineQuery(text), quantity: 1, mlConfidence: mlMatch.confidence };
    }
    if (mlMatch.intent === 'add_medicine_reminder') {
      return {
        intent: 'add_medicine_reminder',
        text,
        medName: extractReminderSubject(text) || 'Daily Medicine',
        time: extractTimeHHMM(text) || '08:30',
        mlConfidence: mlMatch.confidence
      };
    }
    return { intent: mlMatch.intent, text, mlConfidence: mlMatch.confidence };
  }

  return { intent: 'unknown', text, mlConfidence: mlMatch.confidence };
}
