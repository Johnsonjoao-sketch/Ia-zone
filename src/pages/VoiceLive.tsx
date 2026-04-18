import { useState, useRef, useEffect } from 'react';
import { getGeminiClient, ensureUserSelectedApiKey } from '../lib/gemini';
import { Button } from '../components/ui/button';
import { Mic, Square, Loader2, Volume2 } from 'lucide-react';
import { Modality, LiveServerMessage } from '@google/genai';
import { toast } from 'sonner';

export function VoiceLive() {
  const [isRecording, setIsRecording] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [transcript, setTranscript] = useState<{role: string, text: string}[]>([]);
  
  const sessionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  
  const nextPlayTimeRef = useRef<number>(0);

  const startSession = async () => {
    setIsConnecting(true);
    setTranscript([]);
    
    try {
      await ensureUserSelectedApiKey();
      const ai = getGeminiClient();
      
      const sessionPromise = ai.live.connect({
        model: "gemini-3.1-flash-live-preview",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          systemInstruction: "You are a friendly and helpful voice assistant. Keep answers conversational and concise.",
        },
        callbacks: {
          onopen: async () => {
            // Setup Mic
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaStreamRef.current = stream;
            
            const ctx = new AudioContext({ sampleRate: 16000 });
            audioContextRef.current = ctx;
            nextPlayTimeRef.current = ctx.currentTime;
            
            const source = ctx.createMediaStreamSource(stream);
            const processor = ctx.createScriptProcessor(4096, 1, 1);
            scriptProcessorRef.current = processor;
            
            processor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const pcm16 = new Int16Array(inputData.length);
              for (let i = 0; i < inputData.length; i++) {
                  pcm16[i] = Math.max(-1, Math.min(1, inputData[i])) * 32767;
              }
              const bytes = new Uint8Array(pcm16.buffer);
              // convert bytes to base64
              let binary = '';
              for(let i=0; i<bytes.length; i++) binary += String.fromCharCode(bytes[i]);
              const base64Data = btoa(binary);

              sessionPromise.then(session => {
                session.sendRealtimeInput({
                  audio: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
                });
              });
            };

            source.connect(processor);
            processor.connect(ctx.destination);
            
            setIsRecording(true);
            setIsConnecting(false);
          },
          onmessage: async (message: LiveServerMessage) => {
            // Audio output decoding
            const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio && audioContextRef.current) {
              const ctx = audioContextRef.current;
              const binaryString = atob(base64Audio);
              const len = binaryString.length;
              const bytes = new Uint8Array(len);
              for (let i = 0; i < len; i++) {
                 bytes[i] = binaryString.charCodeAt(i);
              }
              const pcm16 = new Int16Array(bytes.buffer);
              const audioFloat32 = new Float32Array(pcm16.length);
              for (let i=0; i<pcm16.length; i++) {
                 audioFloat32[i] = pcm16[i] / 32768.0;
              }
              
              const audioBuffer = ctx.createBuffer(1, audioFloat32.length, 24000);
              audioBuffer.getChannelData(0).set(audioFloat32);
              
              const source = ctx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(ctx.destination);
              
              if (nextPlayTimeRef.current < ctx.currentTime) {
                nextPlayTimeRef.current = ctx.currentTime;
              }
              source.start(nextPlayTimeRef.current);
              nextPlayTimeRef.current += audioBuffer.duration;
            }
            
            // Handle Interruption
            if (message.serverContent?.interrupted && audioContextRef.current) {
              nextPlayTimeRef.current = audioContextRef.current.currentTime;
              // Proper way strictly implies recreating context or stopping source nodes, simplistic approach: update nextPlayTime
            }
            
            // Handle outputting text just as a log, this example relies on pure voice interaction 
          },
          onerror: (error: any) => {
             console.error("Live API Error:", error);
             toast.error('Voice connection error');
             stopSession();
          },
          onclose: () => {
             stopSession();
          }
        }
      });
      
      sessionRef.current = await sessionPromise;
      
    } catch (e: any) {
      toast.error('Live API connection failed: ' + e.message);
      setIsConnecting(false);
      console.error(e);
    }
  };

  const stopSession = () => {
    setIsRecording(false);
    if (sessionRef.current) {
      // @ts-ignore
      sessionRef.current.close?.();
      sessionRef.current = null;
    }
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.disconnect();
      scriptProcessorRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
  };

  useEffect(() => {
    return () => { stopSession(); };
  }, []);

  return (
    <div className="flex flex-col h-full bg-neutral-950 items-center justify-center p-6 relative">
      
      <div className="absolute inset-0 bg-neutral-900 shadow-inner" style={{ 
        backgroundImage: 'radial-gradient(circle at 50% 50%, rgba(200, 200, 255, 0.05) 0%, transparent 60%)',
        opacity: isRecording ? 1 : 0,
        transition: 'opacity 1s ease'
      }} />

      <div className="z-10 flex flex-col items-center">
        {isRecording ? (
          <>
            <div className="w-32 h-32 rounded-full bg-white/10 flex items-center justify-center mb-12 animate-pulse">
               <div className="w-24 h-24 rounded-full bg-white flex items-center justify-center">
                 <Volume2 className="w-10 h-10 text-neutral-900" />
               </div>
            </div>
            <h2 className="text-3xl font-medium text-white tracking-tight mb-2">Listening...</h2>
            <p className="text-neutral-400 mb-12">Speak clearly into your microphone</p>
            
            <Button 
               size="lg" 
               variant="destructive" 
               onClick={stopSession}
               className="rounded-full w-16 h-16 shadow-lg shadow-red-900/20"
            >
              <Square className="w-6 h-6 fill-current" />
            </Button>
          </>
        ) : (
          <>
            <div className="w-32 h-32 rounded-full bg-neutral-900 flex items-center justify-center border border-neutral-800 mb-12 shadow-2xl">
              <Mic className="w-10 h-10 text-neutral-600" />
            </div>
            <h2 className="text-3xl font-medium text-white tracking-tight mb-2">Voice Mode</h2>
            <p className="text-neutral-500 mb-12 max-w-sm text-center">
              Engage in a seamless real-time voice conversation with Gemini 3.1 Flash Live.
            </p>
            
            <Button 
               size="lg" 
               onClick={startSession}
               disabled={isConnecting}
               className="rounded-full w-16 h-16 bg-white text-black hover:bg-neutral-200 shadow-xl shadow-white/10 relative"
            >
              {isConnecting ? <Loader2 className="w-6 h-6 animate-spin" /> : <Mic className="w-6 h-6" />}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
