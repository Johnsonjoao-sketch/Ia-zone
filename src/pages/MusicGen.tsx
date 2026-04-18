import { useState, useEffect } from 'react';
import { useAuth } from '../components/AuthProvider';
import { getGeminiClient, ensureUserSelectedApiKey } from '../lib/gemini';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, addDoc, serverTimestamp, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { Music as MusicIcon, Loader2, Sparkles, Play } from 'lucide-react';
import { toast } from 'sonner';

export function MusicGen() {
  const { user } = useAuth();
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState('lyria-3-clip-preview');
  const [isGenerating, setIsGenerating] = useState(false);
  const [assets, setAssets] = useState<any[]>([]);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'assets'),
      where('authorUid', '==', user.uid),
      where('type', '==', 'music'),
      orderBy('createdAt', 'desc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setAssets(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'assets'));
    return unsubscribe;
  }, [user]);

  const handleGenerate = async () => {
    if (!prompt.trim() || !user) return;
    
    setIsGenerating(true);
    const notificationId = toast.loading('Generating music...', { duration: Infinity });

    try {
      await ensureUserSelectedApiKey();
      const ai = getGeminiClient();

      const response = await ai.models.generateContentStream({
        model,
        contents: prompt
      });

      let audioBase64 = "";
      let mimeType = "audio/wav";

      for await (const chunk of response) {
        const parts = chunk.candidates?.[0]?.content?.parts;
        if (!parts) continue;
        for (const part of parts) {
          if (part.inlineData?.data) {
            if (!audioBase64 && part.inlineData.mimeType) {
              mimeType = part.inlineData.mimeType;
            }
            audioBase64 += part.inlineData.data;
          }
        }
      }

      if (audioBase64) {
        // Construct the full object url later, but for saving we just keep base64
        const dataUrl = `data:${mimeType};base64,${audioBase64}`;
        
        await addDoc(collection(db, 'assets'), {
          authorUid: user.uid,
          type: 'music',
          dataUrl,
          prompt,
          createdAt: serverTimestamp()
        });
        toast.success('Music generated successfully!', { id: notificationId });
      } else {
        throw new Error('No audio returned from the model.');
      }
    } catch (e: any) {
      toast.error('Error generating music: ' + (e.message || 'Unknown error'), { id: notificationId });
      console.error(e);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="p-6 border-b border-neutral-800 bg-neutral-950/50">
        <h1 className="text-2xl font-bold text-white mb-6 flex items-center gap-2">
          <MusicIcon className="w-6 h-6" /> Music Generation
        </h1>
        
        <div className="flex flex-wrap gap-4 items-end max-w-5xl">
          <div className="space-y-1.5 w-full md:w-auto">
            <label className="text-xs font-medium text-neutral-400">Duration / Model</label>
            <Select value={model} onValueChange={setModel}>
              <SelectTrigger className="w-[200px] bg-neutral-900 border-neutral-800">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="lyria-3-clip-preview">Short Clip (~30s)</SelectItem>
                <SelectItem value="lyria-3-pro-preview">Full Track (Pro)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div className="flex-1 min-w-[300px]">
            <form 
              onSubmit={(e) => { e.preventDefault(); handleGenerate(); }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Input 
                  value={prompt}
                  onChange={e => setPrompt(e.target.value)}
                  placeholder="Describe the track you want to compose..."
                  className="w-full bg-neutral-900 border-neutral-800 pr-12 focus-visible:ring-1 focus-visible:ring-white h-11 rounded-xl"
                />
                <Sparkles className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
              </div>
              <Button 
                type="submit" 
                disabled={!prompt.trim() || isGenerating}
                className="bg-white text-black hover:bg-neutral-200 h-11 px-8 rounded-xl font-medium"
              >
                {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Compose'}
              </Button>
            </form>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {assets.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-neutral-500">
            <MusicIcon className="w-16 h-16 mb-4 opacity-20" />
            <p>Your generated tracks will appear here</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {assets.map(asset => (
              <div key={asset.id} className="rounded-2xl p-4 bg-neutral-900 border border-neutral-800 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-full bg-neutral-800 flex items-center justify-center text-white">
                      <Play className="w-4 h-4 ml-1" />
                    </div>
                    <div className="flex-1 truncate">
                      <p className="text-sm font-medium text-white truncate">Generated Track</p>
                      <p className="text-xs text-neutral-500 truncate">{new Date(asset.createdAt?.toDate?.()).toLocaleDateString()}</p>
                    </div>
                  </div>
                  <p className="text-xs text-neutral-400 line-clamp-3 mb-4">{asset.prompt}</p>
                </div>
                <audio controls src={asset.dataUrl} className="w-full h-10" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
