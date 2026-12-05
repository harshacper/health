'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Mic,
  MicOff,
  PhoneCall,
  Send,
  ShoppingCart,
  Sparkles,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import api from '@/lib/clientApi';
import { useCart } from '@/context/CartContext';
import { useSocket } from '@/context/SocketContext';

const QUICK_COMMANDS = [
  'How is my health today?',
  'Log 1 glass of water',
  'Remind me to take medicine at 8 AM',
  'Order Vitamin D3',
  'Book a doctor checkup',
  'What should I eat today?',
  'Track my order'
];

const LANGUAGES = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'हिन्दी' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ' }
];

export default function VoiceCareAgent({ variant = 'header' }) {
  const router = useRouter();
  const { addToCart } = useCart();
  const { pushToast } = useSocket();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [lang, setLang] = useState('en-IN');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [slowVoice, setSlowVoice] = useState(true);
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'agent',
      badge: 'Care Assistant',
      text: 'Hello! I am your VitalCare Voice Assistant. Tap "Speak Now" and tell me what you need — I can log your water or walk, set medicine reminders, order medicines, book a doctor checkup, or send an SOS alert.'
    }
  ]);

  const recognitionRef = useRef(null);

  useEffect(() => {
    setMounted(true);
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakText = (text) => {
    if (!voiceEnabled || typeof window === 'undefined' || !window.speechSynthesis || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = slowVoice ? 0.88 : 1.02;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore browser speech synthesis failures
    }
  };

  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors
    }
    setListening(false);
  };

  const sendCommand = async (rawText) => {
    const text = String(rawText || '').trim();
    if (!text || busy) return;

    const userMsg = { id: `u-${Date.now()}`, sender: 'user', text };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setBusy(true);

    try {
      const res = await api.post('/agent', { transcript: text });
      const data = res.data;

      if (data.addToCartMedicine) {
        addToCart(data.addToCartMedicine, data.addToCartQty || 1);
      }
      if (data.routineUpdated && typeof window !== 'undefined') {
        window.dispatchEvent(new Event('vitalcare:routine-updated'));
      }
      if (data.intent === 'emergency') {
        pushToast({
          title: data.badge || 'SOS Dispatched',
          message: 'Emergency coordinators and contacts have been alerted.'
        });
      }

      const agentMsg = {
        id: `a-${Date.now()}`,
        sender: 'agent',
        badge: data.badge || 'Care Assistant',
        text: data.replyText,
        intent: data.intent,
        navigateTo: data.navigateTo,
        callLinks: data.callLinks,
        addedToCart: Boolean(data.addToCartMedicine)
      };

      setMessages((prev) => [...prev, agentMsg]);
      speakText(data.replyText);

      if (data.intent === 'navigate' && data.navigateTo) {
        setTimeout(() => {
          setOpen(false);
          if (data.navigateTo.endsWith('.html')) {
            window.location.href = data.navigateTo;
          } else {
            router.push(data.navigateTo);
          }
        }, 1200);
      }
    } catch (err) {
      const fallback = err.response?.data?.error || 'Sorry, I could not process that right now. Please try again.';
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, sender: 'agent', badge: 'Notice', text: fallback }
      ]);
      speakText(fallback);
    } finally {
      setBusy(false);
    }
  };

  const startListening = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      const msg = 'Voice microphone is not supported in this browser. Please type your request below or tap one of the quick buttons.';
      setMessages((prev) => [...prev, { id: `n-${Date.now()}`, sender: 'agent', badge: 'Voice Notice', text: msg }]);
      speakText(msg);
      return;
    }

    try {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      const recognizer = new SpeechRecognition();
      recognizer.lang = lang;
      recognizer.interimResults = false;
      recognizer.maxAlternatives = 1;
      recognitionRef.current = recognizer;

      recognizer.onstart = () => setListening(true);
      recognizer.onresult = (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript || '';
        setListening(false);
        if (spoken.trim()) {
          sendCommand(spoken);
        }
      };
      recognizer.onerror = () => {
        setListening(false);
      };
      recognizer.onend = () => {
        setListening(false);
      };
      recognizer.start();
    } catch {
      setListening(false);
    }
  };

  const handleOpen = () => {
    setOpen(true);
    const lastAgent = [...messages].reverse().find((m) => m.sender === 'agent');
    if (lastAgent && messages.length === 1) {
      speakText(lastAgent.text);
    }
  };

  const buttonClass =
    variant === 'hero'
      ? 'inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm transition'
      : variant === 'dashboard'
        ? 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition'
        : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-semibold text-xs shadow-sm transition';

  const modal =
    open && mounted
      ? createPortal(
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="voice-agent-title"
          >
            <div className="bg-white rounded-3xl border border-neutral-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
              {/* Top Bar */}
              <div className="bg-neutral-950 text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-600 flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h2 id="voice-agent-title" className="font-extrabold text-base leading-tight">
                      VitalCare Senior Voice Assistant
                    </h2>
                    <p className="text-xs text-neutral-300">
                      Speak naturally to set routines, order medicines, or book checkups
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label="Assistant language"
                    value={lang}
                    onChange={(e) => setLang(e.target.value)}
                    className="bg-neutral-800 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-neutral-700"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !voiceEnabled;
                      setVoiceEnabled(next);
                      if (!next && window.speechSynthesis) window.speechSynthesis.cancel();
                    }}
                    className="p-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white"
                    title={voiceEnabled ? 'Mute Voice Replies' : 'Enable Voice Replies'}
                  >
                    {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlowVoice((v) => !v)}
                    className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[11px] font-bold text-white"
                    title="Toggle calm slow speech speed"
                  >
                    {slowVoice ? 'Calm 0.9x' : 'Normal 1x'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopListening();
                      if (window.speechSynthesis) window.speechSynthesis.cancel();
                      setOpen(false);
                    }}
                    className="p-2 rounded-lg hover:bg-neutral-800 text-white"
                    aria-label="Close Voice Assistant"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Conversation History */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-neutral-50">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm sm:text-base leading-relaxed shadow-sm ${
                        m.sender === 'user'
                          ? 'bg-neutral-900 text-white'
                          : 'bg-white border border-neutral-200 text-neutral-900'
                      }`}
                    >
                      {m.badge && (
                        <span className="inline-block mb-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-neutral-100 text-neutral-800 border border-neutral-200">
                          {m.badge}
                        </span>
                      )}
                      <p>{m.text}</p>

                      {m.sender === 'agent' && (
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => speakText(m.text)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-xs font-bold text-neutral-800"
                          >
                            <Volume2 className="w-3.5 h-3.5" /> Read Aloud
                          </button>

                          {m.addedToCart && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpen(false);
                                router.push('/checkout');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black hover:bg-neutral-800 text-xs font-bold text-white"
                            >
                              <ShoppingCart className="w-3.5 h-3.5" /> Go to Checkout
                            </button>
                          )}

                          {m.navigateTo && m.intent !== 'navigate' && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpen(false);
                                router.push(m.navigateTo);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black hover:bg-neutral-800 text-xs font-bold text-white"
                            >
                              Open <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {Array.isArray(m.callLinks) &&
                            m.callLinks.map((num) => (
                              <a
                                key={num}
                                href={`tel:${num}`}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-bold text-white"
                              >
                                <PhoneCall className="w-3.5 h-3.5" /> Call {num}
                              </a>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Senior-Friendly Tap Chips */}
              <div className="px-5 py-3 bg-white border-t border-neutral-200 space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_COMMANDS.map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      disabled={busy}
                      onClick={() => sendCommand(cmd)}
                      className="px-3 py-1.5 rounded-full border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-xs font-semibold text-neutral-800 transition"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>

                {/* Large Speak Button + Text Input */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendCommand(input);
                  }}
                  className="flex flex-col sm:flex-row gap-2.5"
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={listening ? stopListening : startListening}
                    className={`px-5 py-3.5 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 shrink-0 transition ${
                      listening
                        ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                    {listening ? 'Listening... Tap to Stop' : 'Speak Now'}
                  </button>

                  <div className="flex flex-1 gap-2">
                    <input
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder="Or type here (e.g., Book Vitamin D3, Log water)..."
                      className="flex-1 px-4 py-3 rounded-2xl border border-neutral-300 text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-black"
                    />
                    <button
                      type="submit"
                      disabled={busy || !input.trim()}
                      className="px-4 py-3 rounded-2xl bg-black hover:bg-neutral-800 text-white font-bold text-sm inline-flex items-center gap-1.5 disabled:opacity-40"
                    >
                      <Send className="w-4 h-4" />
                      <span className="hidden sm:inline">Ask</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button type="button" onClick={handleOpen} className={buttonClass}>
        <Mic className={variant === 'header' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        <span>{variant === 'header' ? 'Voice Assistant' : 'Talk to Voice Assistant'}</span>
      </button>
      {modal}
    </>
  );
}
