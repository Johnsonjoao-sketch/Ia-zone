import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../components/AuthProvider';
import { getGeminiClient, ensureUserSelectedApiKey, getApiKey } from '../lib/gemini';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, addDoc, serverTimestamp, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { Video as VideoIcon, Loader2, Sparkles, Image as ImageIcon, Upload } from 'lucide-react';
import { toast } from 'sonner';

export function VideoGen() {
  const { user } = useAuth();
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [isGenerating, setIsGenerating] = useState(false);
  const [assets, setAssets] = useState<any[]>([]);
  const [uploadedImage, setUploadedImage] = useState<{ bytes: string; mimeType: string; url: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'assets'),
      where('authorUid', '==', user.uid),
      where('type', '==', 'video'),
      orderBy('createdAt', 'desc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setAssets(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'assets'));
    return unsubscribe;
  }, [user]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      const base64Index = dataUrl.indexOf('base64,') + 7;
      setUploadedImage({
        bytes: dataUrl.substring(base64Index),
        mimeType: file.type,
        url: dataUrl
      });
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async () => {
    if ((!prompt.trim() && !uploadedImage) || !user) return;
    
    setIsGenerating(true);
    const notificationId = toast.loading('Generating video... This may take several minutes.', { duration: Infinity });

    try {
      await ensureUserSelectedApiKey();
      const ai = getGeminiClient();

      let operation = await ai.models.generateVideos({
        model: 'veo-3.1-fast-generate-preview',
        prompt: prompt || 'Animate this video',
        ...(uploadedImage && {
          image: {
            imageBytes: uploadedImage.bytes,
            mimeType: uploadedImage.mimeType,
          }
        }),
        config: {
          numberOfVideos: 1,
          resolution: '720p',
          aspectRatio
        }
      });

      // Poll
      while (!operation.done) {
        await new Promise(resolve => setTimeout(resolve, 10000));
        operation = await ai.operations.getVideosOperation({operation});
      }

      const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
      if (downloadLink) {
        // Fetch the actual video using API Key
        const apiKey = getApiKey();
        const response = await fetch(downloadLink, {
          method: 'GET',
          headers: { 'x-goog-api-key': apiKey },
        });
        
        if (!response.ok) throw new Error('Failed to fetch generated video.');
        
        const blob = await response.blob();
        const reader = new FileReader();
        reader.readAsDataURL(blob);
        reader.onloadend = async () => {
          const videoDataUrl = reader.result as string;
          await addDoc(collection(db, 'assets'), {
            authorUid: user.uid,
            type: 'video',
            dataUrl: videoDataUrl,
            prompt,
            createdAt: serverTimestamp()
          });
          toast.success('Video generated!', { id: notificationId });
        };
      } else {
        throw new Error('No video URL returned.');
      }
    } catch (e: any) {
      toast.error('Error generating video: ' + (e.message || 'Unknown error'), { id: notificationId });
      console.error(e);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="p-6 border-b border-neutral-800 bg-neutral-950/50">
        <h1 className="text-2xl font-bold text-white mb-6 flex items-center gap-2">
          <VideoIcon className="w-6 h-6" /> Text/Image to Video
        </h1>
        
        <div className="flex flex-col gap-6 max-w-5xl">
          <div className="flex flex-wrap items-end gap-4">
             {/* Upload Image Button */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-neutral-400">Starting Image</label>
              <div 
                className="w-[120px] h-[120px] border-2 border-dashed border-neutral-800 hover:border-neutral-700 bg-neutral-900 rounded-xl flex flex-col items-center justify-center cursor-pointer overflow-hidden transition-colors"
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadedImage ? (
                  <img src={uploadedImage.url} alt="Uploaded" className="w-full h-full object-cover" />
                ) : (
                  <div className="text-neutral-500 flex flex-col items-center">
                    <Upload className="w-6 h-6 mb-2" />
                    <span className="text-xs">Upload</span>
                  </div>
                )}
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileUpload} 
                  accept="image/png, image/jpeg, image/webp" 
                  className="hidden" 
                />
              </div>
              {uploadedImage && (
                <Button variant="ghost" size="sm" onClick={() => setUploadedImage(null)} className="h-6 text-xs text-red-500 hover:text-red-400">
                  Remove
                </Button>
              )}
            </div>

            <div className="flex-1 flex flex-col gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-neutral-400">Aspect Ratio</label>
                <Select value={aspectRatio} onValueChange={setAspectRatio}>
                  <SelectTrigger className="w-[140px] bg-neutral-900 border-neutral-800 text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="16:9">16:9 (Landscape)</SelectItem>
                    <SelectItem value="9:16">9:16 (Portrait)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2 w-full">
                <div className="relative flex-1">
                  <Input 
                    value={prompt}
                    onChange={e => setPrompt(e.target.value)}
                    placeholder="Describe how the image should animate..."
                    className="w-full bg-neutral-900 border-neutral-800 pr-12 focus-visible:ring-1 focus-visible:ring-white h-11 rounded-xl"
                  />
                  <Sparkles className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                </div>
                <Button 
                  onClick={handleGenerate} 
                  disabled={(prompt.trim() === '' && !uploadedImage) || isGenerating}
                  className="bg-white text-black hover:bg-neutral-200 h-11 px-8 rounded-xl font-medium"
                >
                  {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Generate'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {assets.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-neutral-500">
            <VideoIcon className="w-16 h-16 mb-4 opacity-20" />
            <p>Your generated videos will appear here</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {assets.map(asset => (
              <div key={asset.id} className="relative group rounded-2xl overflow-hidden bg-neutral-900 border border-neutral-800 aspect-video">
                 {/* Video player */}
                 <video controls src={asset.dataUrl} className="w-full h-full object-cover" />
                <div className="absolute inset-x-0 top-0 p-4 bg-gradient-to-b from-black/80 to-transparent pointer-events-none">
                  <p className="text-white text-sm line-clamp-2 drop-shadow-md">{asset.prompt}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
