import { useState, useEffect } from 'react';
import { useAuth } from '../components/AuthProvider';
import { getGeminiClient, ensureUserSelectedApiKey } from '../lib/gemini';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, addDoc, serverTimestamp, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { Image as ImageIcon, Loader2, Sparkles, Download } from 'lucide-react';
import { toast } from 'sonner';

export function ImageGen() {
  const { user } = useAuth();
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState('gemini-3.1-flash-image-preview');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [imageSize, setImageSize] = useState('1K');
  const [isGenerating, setIsGenerating] = useState(false);
  const [assets, setAssets] = useState<any[]>([]);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'assets'),
      where('authorUid', '==', user.uid),
      where('type', '==', 'image'),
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
    try {
      await ensureUserSelectedApiKey();
      const ai = getGeminiClient();

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          // @ts-ignore - The types might be slightly outdated
          imageConfig: {
            aspectRatio,
            imageSize
          }
        }
      });

      let base64Image = '';
      const parts = response.candidates?.[0]?.content?.parts;
      if (parts) {
        for (const part of parts) {
          if (part.inlineData?.data) {
            base64Image = `data:image/jpeg;base64,${part.inlineData.data}`;
            break;
          }
        }
      }

      if (base64Image) {
        // Save to Firestore
        await addDoc(collection(db, 'assets'), {
          authorUid: user.uid,
          type: 'image',
          dataUrl: base64Image,
          prompt,
          createdAt: serverTimestamp()
        });
        toast.success('Image generated!');
      } else {
        toast.error('No image returned from the model.');
      }
    } catch (e: any) {
      toast.error(e.message || 'Error generating image');
      console.error(e);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="p-6 border-b border-neutral-800 bg-neutral-950/50">
        <h1 className="text-2xl font-bold text-white mb-6 flex items-center gap-2">
          <ImageIcon className="w-6 h-6" /> Image Generation
        </h1>
        
        <div className="flex flex-wrap gap-4 items-end max-w-5xl">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full md:w-auto">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-400">Model</label>
              <Select value={model} onValueChange={setModel}>
                <SelectTrigger className="w-[200px] bg-neutral-900 border-neutral-800">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="gemini-3.1-flash-image-preview">Flash Image (Preview)</SelectItem>
                  <SelectItem value="gemini-3-pro-image-preview">Pro Image (Studio Quality)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-400">Aspect Ratio</label>
              <Select value={aspectRatio} onValueChange={setAspectRatio}>
                <SelectTrigger className="w-[120px] bg-neutral-900 border-neutral-800">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1:1">1:1</SelectItem>
                  <SelectItem value="2:3">2:3</SelectItem>
                  <SelectItem value="3:2">3:2</SelectItem>
                  <SelectItem value="3:4">3:4</SelectItem>
                  <SelectItem value="4:3">4:3</SelectItem>
                  <SelectItem value="9:16">9:16</SelectItem>
                  <SelectItem value="16:9">16:9</SelectItem>
                  <SelectItem value="21:9">21:9</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-400">Resolution</label>
              <Select value={imageSize} onValueChange={setImageSize}>
                <SelectTrigger className="w-[100px] bg-neutral-900 border-neutral-800">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1K">1K</SelectItem>
                  <SelectItem value="2K">2K</SelectItem>
                  <SelectItem value="4K">4K</SelectItem>
                </SelectContent>
              </Select>
            </div>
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
                  placeholder="Describe the image you want to see..."
                  className="w-full bg-neutral-900 border-neutral-800 pr-12 focus-visible:ring-1 focus-visible:ring-white h-11 rounded-xl"
                />
                <Sparkles className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
              </div>
              <Button 
                type="submit" 
                disabled={!prompt.trim() || isGenerating}
                className="bg-white text-black hover:bg-neutral-200 h-11 px-8 rounded-xl font-medium"
              >
                {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Generate'}
              </Button>
            </form>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {assets.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-neutral-500">
            <ImageIcon className="w-16 h-16 mb-4 opacity-20" />
            <p>Your generated images will appear here</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {assets.map(asset => (
              <div key={asset.id} className="relative group rounded-2xl overflow-hidden bg-neutral-900 border border-neutral-800">
                <img src={asset.dataUrl} alt={asset.prompt} className="w-full h-auto object-cover" />
                <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/90 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                  <p className="text-white text-sm line-clamp-3">{asset.prompt}</p>
                  <div className="mt-3 flex justify-end">
                    <a href={asset.dataUrl} download="generated-image.jpg">
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-neutral-300 hover:text-white">
                        <Download className="w-4 h-4" />
                      </Button>
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
