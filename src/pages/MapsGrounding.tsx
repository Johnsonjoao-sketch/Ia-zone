import { useState, useRef, useEffect } from 'react';
import { getGeminiClient } from '../lib/gemini';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { MapPin, Loader2, Navigation, ExternalLink } from 'lucide-react';
import Markdown from 'react-markdown';
import { toast } from 'sonner';

export function MapsGrounding() {
  const [prompt, setPrompt] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState<{ query: string; answer: string; links: any[] }[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [results]);

  const handleSearch = async () => {
    if (!prompt.trim()) return;
    
    setIsSearching(true);
    const currentQuery = prompt;
    setPrompt('');

    try {
      const ai = getGeminiClient();
      
      let latLng;
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
        });
        latLng = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude
        };
      } catch (err) {
        console.warn('Geolocation not available/allowed', err);
        // Fallback to no latLng
      }

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: currentQuery,
        config: {
          tools: [{ googleMaps: {} }],
          ...(latLng && {
            // @ts-ignore - Beta typings
            toolConfig: {
              retrievalConfig: {
                latLng
              }
            }
          })
        }
      });

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const links = chunks.map((c: any) => c.maps).filter(Boolean);

      setResults(prev => [...prev, {
        query: currentQuery,
        answer: response.text || 'No places found.',
        links
      }]);
    } catch (e: any) {
      toast.error(e.message || 'Error occurred during maps search');
      console.error(e);
      setPrompt(currentQuery); // restore prompt
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-neutral-900 border-l border-neutral-800">
      <div className="p-6 border-b border-neutral-800 bg-neutral-900/50 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <MapPin className="w-6 h-6" /> Google Maps Grounding
        </h1>
      </div>

      <div className="flex-1 overflow-y-auto p-6" ref={scrollRef}>
        <div className="max-w-4xl mx-auto space-y-12 pb-24">
          {results.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-neutral-500 pt-20">
              <MapPin className="w-16 h-16 mb-4 opacity-20" />
              <p>Ask for places, restaurants, or directions. Make sure location is enabled.</p>
            </div>
          ) : (
            results.map((res, i) => (
              <div key={i} className="space-y-6">
                <h2 className="text-xl font-medium text-white flex items-center gap-2">
                  <Navigation className="w-5 h-5 text-neutral-400" />
                  {res.query}
                </h2>
                <div className="markdown-body prose prose-invert max-w-none">
                  <Markdown>{res.answer}</Markdown>
                </div>
                {res.links.length > 0 && (
                  <div className="mt-4 p-4 rounded-xl bg-neutral-800/40 border border-neutral-800">
                    <h3 className="text-sm font-semibold text-neutral-300 uppercase tracking-wider mb-3">Places</h3>
                    <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {res.links.map((link, j) => (
                        <li key={j} className="flex flex-col bg-neutral-800 p-3 rounded-lg border border-neutral-700">
                          <a 
                            href={link.uri || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(link.title || '')}`} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 text-sm text-neutral-200 hover:text-white transition-colors font-medium mb-1"
                          >
                            <ExternalLink className="w-3 h-3 flex-shrink-0" />
                            <span className="truncate">{link.title || link.uri || 'View on Maps'}</span>
                          </a>
                          
                          {/* Extracts snippets if present */}
                          {link.placeAnswerSources?.reviewSnippets?.length > 0 && (
                            <div className="text-xs text-neutral-400 italic line-clamp-2 mt-1">
                              "{link.placeAnswerSources.reviewSnippets[0]}"
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {i < results.length - 1 && <div className="h-px bg-neutral-800 w-full" />}
              </div>
            ))
          )}
          {isSearching && (
            <div className="flex items-center gap-3 text-neutral-400">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Searching Google Maps...</span>
            </div>
          )}
        </div>
      </div>

      <div className="p-4 w-full bg-neutral-900 border-t border-neutral-800 absolute bottom-0">
        <div className="max-w-4xl mx-auto w-full">
          <form 
            onSubmit={(e) => { e.preventDefault(); handleSearch(); }}
            className="relative flex items-center bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden focus-within:ring-1 focus-within:ring-white transition-all shadow-xl"
          >
            <Input
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              placeholder="E.g., What are good Italian places near me?"
              className="flex-1 border-0 bg-transparent focus-visible:ring-0 px-6 py-6"
            />
            <Button 
              type="submit" 
              size="icon"
              disabled={!prompt.trim() || isSearching}
              className="absolute right-2 rounded-xl bg-white text-black hover:bg-neutral-200 h-10 w-10 disabled:opacity-50"
            >
              <MapPin className="w-4 h-4" />
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
