
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Mic, MicOff, AlertCircle, History, LayoutDashboard, Terminal, ShieldAlert, CheckCircle2, Database } from 'lucide-react';
import { XAxis, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';
import DashboardHeader from './components/DashboardHeader';
import DetectionCard from './components/DetectionCard';
import { AnalysisStatus, DetectionResult } from './types';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { analyzeText } from './services/geminiService';

// Audio Helpers
function decode(base64: string) {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function encode(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

const App: React.FC = () => {
  const [status, setStatus] = useState<AnalysisStatus>(AnalysisStatus.IDLE);
  const [results, setResults] = useState<DetectionResult[]>([]);
  const [activeTranscription, setActiveTranscription] = useState('');
  const [error, setError] = useState<string | null>(null);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const sessionRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const transcriptionBufferRef = useRef<string>('');
  const lastAnalysisTimeRef = useRef<number>(0);

  // Stats for charts
  const stats = results.reduce((acc, curr) => {
    const hour = new Date(curr.timestamp).getHours();
    const existing = acc.find(a => a.hour === hour);
    if (existing) {
      if (curr.isSuspicious) existing.suspicious++;
      else existing.normal++;
    } else {
      acc.push({ hour, suspicious: curr.isSuspicious ? 1 : 0, normal: curr.isSuspicious ? 0 : 1 });
    }
    return acc;
  }, [] as { hour: number; suspicious: number; normal: number }[]);

  const triggerAnalysis = async (text: string) => {
    if (!text || text.trim().length < 15) return;
    
    try {
      const analysis = await analyzeText(text);
      const newResult: DetectionResult = {
        id: Math.random().toString(36).substring(7),
        timestamp: Date.now(),
        transcription: text,
        isSuspicious: analysis.isSuspicious,
        confidence: analysis.confidence,
        reason: analysis.reason,
        category: analysis.category
      };
      setResults(prev => [newResult, ...prev]);
    } catch (err) {
      console.error("Analysis failed", err);
    }
  };

  const startAnalysis = async () => {
    try {
      setError(null);
      setStatus(AnalysisStatus.LISTENING);
      transcriptionBufferRef.current = '';
      
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      audioContextRef.current = audioCtx;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks: {
          onopen: () => {
            const source = audioCtx.createMediaStreamSource(stream);
            const scriptProcessor = audioCtx.createScriptProcessor(4096, 1, 1);
            
            scriptProcessor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const l = inputData.length;
              const int16 = new Int16Array(l);
              for (let i = 0; i < l; i++) {
                int16[i] = inputData[i] * 32768;
              }
              const pcmBlob = {
                data: encode(new Uint8Array(int16.buffer)),
                mimeType: 'audio/pcm;rate=16000',
              };
              
              sessionPromise.then((session) => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
            };

            source.connect(scriptProcessor);
            scriptProcessor.connect(audioCtx.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            // Track input transcription for real-time visualization
            if (message.serverContent?.inputTranscription) {
              const text = message.serverContent.inputTranscription.text;
              setActiveTranscription(prev => (prev + text).slice(-200)); // Keep only recent preview
              transcriptionBufferRef.current += text;

              // Force analysis every 4 seconds or if buffer is large
              const now = Date.now();
              if (now - lastAnalysisTimeRef.current > 4000 && transcriptionBufferRef.current.length > 30) {
                const textToAnalyze = transcriptionBufferRef.current;
                transcriptionBufferRef.current = '';
                lastAnalysisTimeRef.current = now;
                triggerAnalysis(textToAnalyze);
              }
            }

            // Fallback for turn completion
            if (message.serverContent?.turnComplete && transcriptionBufferRef.current.length > 5) {
              const textToAnalyze = transcriptionBufferRef.current;
              transcriptionBufferRef.current = '';
              triggerAnalysis(textToAnalyze);
            }
          },
          onerror: (e) => {
            setError("Analysis session encountered an error.");
            stopAnalysis();
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: "You are the SAFE backend. Transcribe audio segments clearly.",
        }
      });

      sessionRef.current = await sessionPromise;
    } catch (err: any) {
      setError(err.message || "Failed to access microphone.");
      setStatus(AnalysisStatus.IDLE);
    }
  };

  const stopAnalysis = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
    }
    setStatus(AnalysisStatus.IDLE);
    setActiveTranscription('');
    transcriptionBufferRef.current = '';
  };

  return (
    <div className="min-h-screen flex flex-col">
      <DashboardHeader status={status} />
      
      <main className="flex-1 p-6 grid grid-cols-12 gap-6 overflow-hidden">
        
        {/* Left Control & Stats Panel */}
        <div className="col-span-12 lg:col-span-3 space-y-6 flex flex-col">
          <div className="glass p-6 rounded-2xl border-l-4 border-indigo-500">
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
              <LayoutDashboard className="w-5 h-5 text-indigo-400" />
              Engine Control
            </h2>
            <div className="space-y-4">
              {status === AnalysisStatus.IDLE ? (
                <button 
                  onClick={startAnalysis}
                  className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold flex items-center justify-center gap-3 transition-all active:scale-95 shadow-lg shadow-indigo-600/20"
                >
                  <Mic className="w-5 h-5" /> START MONITORING
                </button>
              ) : (
                <button 
                  onClick={stopAnalysis}
                  className="w-full py-4 bg-red-600 hover:bg-red-500 text-white rounded-xl font-bold flex items-center justify-center gap-3 transition-all active:scale-95 shadow-lg shadow-red-600/20"
                >
                  <MicOff className="w-5 h-5" /> STOP MONITORING
                </button>
              )}
              
              <div className="pt-4 border-t border-slate-700">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-sm text-slate-400">System Latency</span>
                  <span className="text-sm font-mono text-emerald-400">~1.5s</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-slate-400">Engine Type</span>
                  <span className="text-sm font-mono text-indigo-400">GEMINI-3-FLASH</span>
                </div>
              </div>
            </div>
          </div>

          <div className="glass p-6 rounded-2xl flex-1 min-h-[300px]">
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
              <History className="w-5 h-5 text-indigo-400" />
              Activity Trends
            </h2>
            <div className="h-48 w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.length > 0 ? stats : [{hour: 0, suspicious: 0, normal: 0}]}>
                  <defs>
                    <linearGradient id="colorSuspicious" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="hour" hide />
                  <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px' }} />
                  <Area type="monotone" dataKey="suspicious" stroke="#ef4444" fillOpacity={1} fill="url(#colorSuspicious)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <p className="text-xs text-slate-500 mt-4 italic text-center">
              Real-time threat level visualization
            </p>
          </div>
        </div>

        {/* Center Live Monitor Panel */}
        <div className="col-span-12 lg:col-span-6 flex flex-col gap-6">
          <div className="glass rounded-2xl flex-1 flex flex-col relative overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-700/50 flex items-center justify-between">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Terminal className="w-5 h-5 text-indigo-400" />
                Live Audio Stream
              </h2>
              {status === AnalysisStatus.LISTENING && (
                <div className="flex items-center gap-1">
                  {[...Array(5)].map((_, i) => (
                    <div 
                      key={i} 
                      className="w-1 bg-indigo-500 rounded-full animate-bounce"
                      style={{ height: `${Math.random() * 20 + 5}px`, animationDelay: `${i * 0.1}s` }}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 p-6 overflow-y-auto font-mono text-sm space-y-4">
              {results.length === 0 && !activeTranscription && (
                <div className="h-full flex flex-col items-center justify-center text-slate-500 opacity-50 text-center">
                  <ShieldAlert className="w-16 h-16 mb-4" />
                  <p>Awaiting audio input segment...</p>
                  <p className="text-xs">Start monitoring to begin classification</p>
                </div>
              )}
              
              {activeTranscription && (
                <div className="p-4 bg-indigo-500/10 border border-indigo-500/30 rounded-lg animate-pulse">
                  <span className="text-indigo-400 font-bold mr-2 uppercase text-xs">Capturing:</span>
                  <span className="text-slate-300">"...{activeTranscription}"</span>
                </div>
              )}

              <div className="space-y-4">
                {results.map((res) => (
                  <div key={res.id} className={`p-4 rounded-lg border flex gap-4 ${res.isSuspicious ? 'bg-red-500/10 border-red-500/30' : 'bg-slate-800/40 border-slate-700'}`}>
                    <div className={`w-1 rounded-full ${res.isSuspicious ? 'bg-red-500' : 'bg-slate-600'}`} />
                    <div className="flex-1">
                      <div className="flex justify-between items-start text-[10px] uppercase font-bold text-slate-500 mb-1">
                        <span>{new Date(res.timestamp).toLocaleTimeString()}</span>
                        <span className={res.isSuspicious ? 'text-red-400' : 'text-slate-400'}>
                          {res.isSuspicious ? 'THREAT DETECTED' : 'CLEARED'}
                        </span>
                      </div>
                      <p className="text-slate-300">"{res.transcription}"</p>
                      {res.isSuspicious && (
                        <div className="mt-2 text-[10px] text-red-400 font-semibold bg-red-950/20 px-2 py-1 rounded inline-block">
                          Category: {res.category}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {error && (
              <div className="absolute bottom-4 left-4 right-4 bg-red-500/90 text-white px-4 py-2 rounded-lg flex items-center gap-2 backdrop-blur shadow-lg z-20">
                <AlertCircle className="w-4 h-4" />
                <span className="text-xs font-bold">{error}</span>
                <button onClick={() => setError(null)} className="ml-auto text-xs underline">Dismiss</button>
              </div>
            )}
          </div>
        </div>

        {/* Right Event Log Panel */}
        <div className="col-span-12 lg:col-span-3 flex flex-col gap-6 overflow-hidden">
          <div className="glass rounded-2xl flex-1 flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-700/50 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-500" />
              <h2 className="text-lg font-bold">Risk Events</h2>
              <span className="ml-auto bg-red-500 text-white text-[10px] px-2 py-0.5 rounded-full font-bold">
                {results.filter(r => r.isSuspicious).length}
              </span>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {results.filter(r => r.isSuspicious).length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-600 opacity-50 py-12 text-center">
                  <CheckCircle2 className="w-12 h-12 mb-2" />
                  <p className="text-sm font-medium">No threats detected.</p>
                </div>
              ) : (
                results.filter(r => r.isSuspicious).map(res => (
                  <DetectionCard key={res.id} result={res} />
                ))
              )}
            </div>
            
            <div className="p-4 bg-slate-900/50 border-t border-slate-700">
              <button className="w-full py-2 border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-2">
                <Database className="w-4 h-4" /> EXPORT LOGS
              </button>
            </div>
          </div>
        </div>
      </main>

      <footer className="px-8 py-3 bg-slate-900/80 backdrop-blur border-t border-slate-800 text-[10px] flex justify-between text-slate-500 uppercase font-bold tracking-[0.2em]">
        <span>S.A.F.E. ENGINE ACTIVE</span>
        <span className="flex items-center gap-4">
          <span className="flex items-center gap-1"><div className="w-1 h-1 rounded-full bg-emerald-500" /> API: OK</span>
          <span className="flex items-center gap-1"><div className="w-1 h-1 rounded-full bg-emerald-500" /> ENCRYPTION: ACTIVE</span>
        </span>
      </footer>
    </div>
  );
};

export default App;
