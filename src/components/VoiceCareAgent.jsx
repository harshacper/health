'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  ShoppingCart,
  Sparkles,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import api from '@/lib/clientApi';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useSocket } from '@/context/SocketContext';

const QUICK_COMMANDS = [
  'Call me with this time routine',
  'Call me with my full daily plan',
  'Predict my wellness score (ML)',
  'How is my health today?',
  'Log 1 glass of water',
  'Remind me to take medicine at 8 AM',
  'Order Vitamin D3',
  'Book a doctor checkup',
  'What should I eat today?'
];

const LANGUAGES = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'हिन्दी' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ' }
];

function playSubtleRingBeep() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, ctx.currentTime);
    osc.frequency.setValueAtTime(520, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.58);
    setTimeout(() => ctx.close().catch(() => {}), 700);
  } catch {
    // Audio playback optional
  }
}

export default function VoiceCareAgent({ variant = 'header' }) {
  const router = useRouter();
  const { user } = useAuth();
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
  const [activeCall, setActiveCall] = useState(null);
  const [callSeconds, setCallSeconds] = useState(0);
  const [verifyCodeInfo, setVerifyCodeInfo] = useState(null);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'agent',
      badge: 'AI Care Chatbot',
      text: 'Hello! I am your VitalCare AI Care Agent. Tap "Speak Now" or "Call Me (Routine)" — I can call you with your daily routine and automatically cut the call when finished, predict your ML wellness trend, set reminders, order medicines, or book checkups.'
    }
  ]);

  const recognitionRef = useRef(null);
  const callTimerRef = useRef(null);
  const callRingTimerRef = useRef(null);
  const callFallbackTimerRef = useRef(null);
  const callCancelRef = useRef(false);

  useEffect(() => {
    setMounted(true);
    return () => {
      callCancelRef.current = true;
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      clearInterval(callTimerRef.current);
      clearTimeout(callRingTimerRef.current);
      clearTimeout(callFallbackTimerRef.current);
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const endActiveCall = (reason = 'Call Ended (Auto-Cut)') => {
    callCancelRef.current = true;
    clearInterval(callTimerRef.current);
    clearTimeout(callRingTimerRef.current);
    clearTimeout(callFallbackTimerRef.current);
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setActiveCall((prev) => (prev ? { ...prev, phase: 'ended', endReason: reason } : null));
  };

  const pickPreferredVoice = () => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return null;
    const voices = window.speechSynthesis.getVoices?.() || [];
    return (
      voices.find((v) => /en-IN/i.test(v.lang)) ||
      voices.find((v) => /^en/i.test(v.lang)) ||
      voices[0] ||
      null
    );
  };

  const startLiveAiCall = (voiceCallData) => {
    callCancelRef.current = false;
    clearInterval(callTimerRef.current);
    clearTimeout(callRingTimerRef.current);
    clearTimeout(callFallbackTimerRef.current);
    setCallSeconds(0);
    setVerifyCodeInfo(null);

    const segments =
      Array.isArray(voiceCallData.segments) && voiceCallData.segments.length
        ? voiceCallData.segments
        : [{ id: 'full', title: 'Daily Routine Plan', periodLabel: 'Active', text: voiceCallData.script || '' }];

    setActiveCall({
      phase: 'ringing',
      phone: voiceCallData.phone || user?.phone || 'Your Device',
      callStatus: voiceCallData.callStatus,
      callSid: voiceCallData.callSid || '',
      twilioTrialRestricted: Boolean(voiceCallData.twilioTrialRestricted),
      verifiedNumbers: Array.isArray(voiceCallData.verifiedNumbers) ? voiceCallData.verifiedNumbers : [],
      callMode: voiceCallData.callMode || 'smart',
      clock: voiceCallData.clock || null,
      segments,
      activeSegmentIdx: 0,
      script: voiceCallData.script,
      notice: voiceCallData.notice,
      ml: voiceCallData.ml
    });

    playSubtleRingBeep();

    callRingTimerRef.current = setTimeout(() => {
      if (callCancelRef.current) return;
      setActiveCall((prev) => (prev ? { ...prev, phase: 'connected' } : null));
      callTimerRef.current = setInterval(() => {
        setCallSeconds((s) => s + 1);
      }, 1000);

      // When Twilio placed a real carrier phone call, let the mobile phone speak TwiML
      // instead of overlapping with browser speechSynthesis.
      if (voiceCallData.callStatus === 'initiated') {
        callFallbackTimerRef.current = setTimeout(() => {
          if (!callCancelRef.current) {
            endActiveCall(`Phone call to ${voiceCallData.phone} delivered & auto-hung up`);
          }
        }, 35000);
        return;
      }

      const speakSegment = (idx) => {
        if (callCancelRef.current) return;
        if (idx >= segments.length) {
          endActiveCall('Routine delivered • Call cut automatically');
          return;
        }
        setActiveCall((prev) => (prev ? { ...prev, activeSegmentIdx: idx } : null));
        const segText = segments[idx]?.text;
        if (typeof window !== 'undefined' && window.speechSynthesis && segText) {
          try {
            const utter = new SpeechSynthesisUtterance(segText);
            const preferred = pickPreferredVoice();
            if (preferred) utter.voice = preferred;
            utter.lang = preferred?.lang || 'en-IN';
            utter.rate = slowVoice ? 0.92 : 1.02;
            utter.onend = () => {
              if (!callCancelRef.current) speakSegment(idx + 1);
            };
            utter.onerror = () => {
              if (!callCancelRef.current) speakSegment(idx + 1);
            };
            window.speechSynthesis.speak(utter);
          } catch {
            callFallbackTimerRef.current = setTimeout(() => speakSegment(idx + 1), 3500);
          }
        } else {
          callFallbackTimerRef.current = setTimeout(() => speakSegment(idx + 1), 3500);
        }
      };

      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      speakSegment(0);

      callFallbackTimerRef.current = setTimeout(() => {
        if (!callCancelRef.current) {
          endActiveCall('Routine delivered • Call cut automatically');
        }
      }, Math.max(30000, segments.length * 14000));
    }, 1000);
  };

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

  useEffect(() => {
    if (variant !== 'header' || typeof window === 'undefined') return undefined;
    const handleOpenCallEvent = (e) => {
      const voiceCallData = e.detail?.voiceCallData;
      if (!voiceCallData) return;
      setOpen(true);
      setMessages((prev) => [
        ...prev,
        {
          id: `call-ext-${Date.now()}`,
          sender: 'agent',
          badge: voiceCallData.clock?.periodTitle || 'AI Voice Call',
          text: voiceCallData.notice,
          mlInsights: voiceCallData.ml
        }
      ]);
      startLiveAiCall(voiceCallData);
    };
    window.addEventListener('vitalcare:open-voice-call', handleOpenCallEvent);
    return () => window.removeEventListener('vitalcare:open-voice-call', handleOpenCallEvent);
  }, [variant, user, slowVoice]);

  const handleTriggerDirectCall = async (callMode = 'smart', targetPhone = '', savePhone = false) => {
    if (busy) return;
    if (!user) {
      setOpen(false);
      router.push('/auth');
      return;
    }
    setBusy(true);
    try {
      const res = await api.post('/voice-call', {
        callMode,
        phone: targetPhone,
        savePhone,
        tzOffsetMinutes: new Date().getTimezoneOffset()
      });
      const data = res.data;
      setMessages((prev) => [
        ...prev,
        {
          id: `call-${Date.now()}`,
          sender: 'agent',
          badge: data.callStatus === 'initiated' ? 'Twilio Call Placed' : data.clock?.periodTitle || 'AI Voice Call',
          text: data.notice,
          mlInsights: data.ml
        }
      ]);
      startLiveAiCall(data);
    } catch (err) {
      const errMsg = err.response?.data?.error || 'Could not initiate routine voice call.';
      setMessages((prev) => [...prev, { id: `ce-${Date.now()}`, sender: 'agent', badge: 'Call Notice', text: errMsg }]);
      speakText(errMsg);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyNumberNow = async (phoneToVerify) => {
    if (!phoneToVerify || busy) return;
    setBusy(true);
    try {
      const res = await api.post('/voice-call/verify', { phone: phoneToVerify });
      setVerifyCodeInfo(res.data);
      setMessages((prev) => [
        ...prev,
        {
          id: `ver-${Date.now()}`,
          sender: 'agent',
          badge: res.data.alreadyVerified ? 'Verified' : `Verification Code: ${res.data.validationCode}`,
          text: res.data.message
        }
      ]);
    } catch (err) {
      const msg = err.response?.data?.error || 'Could not start phone verification call.';
      setMessages((prev) => [...prev, { id: `vere-${Date.now()}`, sender: 'agent', badge: 'Notice', text: msg }]);
    } finally {
      setBusy(false);
    }
  };

  const sendCommand = async (rawText) => {
    const text = String(rawText || '').trim();
    if (!text || busy) return;

    const userMsg = { id: `u-${Date.now()}`, sender: 'user', text };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setBusy(true);

    try {
      const res = await api.post('/agent', {
        transcript: text,
        tzOffsetMinutes: new Date().getTimezoneOffset()
      });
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
        badge: data.badge || 'AI Care Agent',
        text: data.replyText,
        intent: data.intent,
        navigateTo: data.navigateTo,
        callLinks: data.callLinks,
        mlInsights: data.mlInsights,
        addedToCart: Boolean(data.addToCartMedicine)
      };

      setMessages((prev) => [...prev, agentMsg]);

      if (data.voiceCall) {
        startLiveAiCall(data.voiceCall);
      } else {
        speakText(data.replyText);
      }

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
                      VitalCare AI Calling &amp; ML Chatbot
                    </h2>
                    <p className="text-xs text-neutral-300">
                      Voice chatbot, routine outbound calls (auto-cut), &amp; ML health forecasting
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleTriggerDirectCall('current_time')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    This Time Call
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleTriggerDirectCall('daily_plan')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold border border-neutral-700"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    Daily Plan Call
                  </button>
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
                      endActiveCall('Closed');
                      setActiveCall(null);
                      setOpen(false);
                    }}
                    className="p-2 rounded-lg hover:bg-neutral-800 text-white"
                    aria-label="Close Voice Assistant"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Active AI Voice Call Screen */}
              {activeCall && (
                <div className="bg-neutral-900 text-white px-5 py-4 border-b border-neutral-800 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          activeCall.phase === 'ended'
                            ? 'bg-neutral-700'
                            : activeCall.phase === 'ringing'
                              ? 'bg-amber-500 animate-pulse'
                              : 'bg-emerald-600 animate-pulse'
                        }`}
                      >
                        <PhoneCall className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <p className="text-sm font-extrabold">
                          {activeCall.phase === 'ringing'
                            ? `Dialing ${activeCall.phone}...`
                            : activeCall.phase === 'connected'
                              ? activeCall.callStatus === 'initiated'
                                ? `Real Phone Call Ringing ${activeCall.phone} • ${String(Math.floor(callSeconds / 60)).padStart(2, '0')}:${String(callSeconds % 60).padStart(2, '0')}`
                                : `AI Routine Call Active • ${String(Math.floor(callSeconds / 60)).padStart(2, '0')}:${String(callSeconds % 60).padStart(2, '0')}`
                              : activeCall.endReason || 'Call Ended'}
                        </p>
                        <p className="text-xs text-neutral-300">
                          {activeCall.phase === 'ended'
                            ? 'Routine explanation finished and call hung up automatically.'
                            : activeCall.callStatus === 'initiated'
                              ? 'Answer your mobile phone — Twilio Voice is speaking your routine and auto-cuts on finish.'
                              : activeCall.clock
                                ? `Explaining ${activeCall.clock.periodTitle} (${activeCall.clock.currentTimeLabel}) & daily plan — auto-cuts when finished.`
                                : 'Explaining daily routine & ML forecast — auto-cuts at end.'}
                        </p>
                      </div>
                    </div>

                    {activeCall.phase !== 'ended' ? (
                      <button
                        type="button"
                        onClick={() => endActiveCall('Call Cut Manually')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0"
                      >
                        <PhoneOff className="w-4 h-4" /> Cut Call
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveCall(null)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold"
                      >
                        Dismiss
                      </button>
                    )}
                  </div>

                  {activeCall.twilioTrialRestricted && activeCall.verifiedNumbers?.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-950/70 border border-amber-500/50 px-3 py-2 text-xs text-amber-100">
                      <span>
                        Profile phone ({activeCall.phone}) is unverified on Twilio Trial. Call your verified phone instead:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleVerifyNumberNow(activeCall.phone)}
                          className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px]"
                        >
                          Verify {activeCall.phone} Now
                        </button>
                        {activeCall.verifiedNumbers.map((v) => (
                          <button
                            key={v.phoneNumber}
                            type="button"
                            disabled={busy}
                            onClick={() => handleTriggerDirectCall(activeCall.callMode || 'smart', v.phoneNumber, true)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]"
                          >
                            Call {v.phoneNumber} Now
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {verifyCodeInfo && (
                    <div className="rounded-xl bg-emerald-950/80 border border-emerald-500/60 px-3 py-2 text-xs text-emerald-100 flex items-center justify-between gap-2">
                      <span>{verifyCodeInfo.message}</span>
                      {verifyCodeInfo.validationCode && (
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-extrabold tracking-widest">
                          {verifyCodeInfo.validationCode}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="max-h-44 overflow-y-auto space-y-2 pr-1">
                    {(activeCall.segments || []).map((seg, idx) => {
                      const isCurrent = activeCall.phase === 'connected' && activeCall.activeSegmentIdx === idx;
                      return (
                        <div
                          key={seg.id || idx}
                          className={`rounded-xl px-3 py-2 text-xs leading-relaxed border transition ${
                            isCurrent
                              ? 'bg-emerald-950/90 border-emerald-500 text-white shadow-sm'
                              : seg.activeNow
                                ? 'bg-neutral-800/95 border-amber-500/40 text-neutral-100'
                                : 'bg-neutral-800/60 border-neutral-700/60 text-neutral-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="font-bold text-[11px] text-emerald-300">{seg.title}</span>
                            <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-neutral-900/80 text-neutral-300">
                              {isCurrent ? 'Speaking Now' : seg.periodLabel}
                            </span>
                          </div>
                          <p>{seg.text}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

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

                      {m.mlInsights && (
                        <div className="mt-2.5 grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-neutral-100 border border-neutral-200 text-xs">
                          <div>
                            <p className="text-[10px] text-neutral-500 font-semibold">Tomorrow (ML)</p>
                            <p className="font-extrabold text-neutral-900">
                              {m.mlInsights.forecast.predictedTomorrowScore}% ({m.mlInsights.forecast.trendLabel})
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-neutral-500 font-semibold">Habit Risk</p>
                            <p className="font-extrabold text-neutral-900">
                              {m.mlInsights.risk.riskLevel} ({m.mlInsights.risk.riskPercent}%)
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-neutral-500 font-semibold">Best Call Time</p>
                            <p className="font-extrabold text-neutral-900">{m.mlInsights.optimalCallTime}</p>
                          </div>
                        </div>
                      )}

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
                      placeholder="Ask AI chatbot (e.g., Call me with routine, Predict ML score)..."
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
        <Activity className={variant === 'header' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        <span>{variant === 'header' ? 'AI Care Agent' : 'AI Chatbot & Call Agent'}</span>
      </button>
      {modal}
    </>
  );
}
