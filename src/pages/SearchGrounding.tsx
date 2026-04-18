import { useState, useRef, useEffect } from 'react';
import { getGeminiClient } from '../lib/gemini';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Search as SearchIcon, Loader2, Sparkles, ExternalLink } from 'lucide-react';
import Markdown from 'react-markdown';
import { toast } from 'sonner';

export function SearchGrounding() {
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

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: currentQuery,
        config: {
          tools: [{ googleSearch: {} }],
        }
      });

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const links = chunks.map((c: any) => c.web).filter(Boolean);

      setResults(prev => [...prev, {
        query: currentQuery,
        answer: response.text || 'No concrete answer found.',
        links
      }]);
    } catch (e: any) {
      toast.error(e.message || 'Error occurred during search');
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
          <SearchIcon className="w-6 h-6" /> Google Search Grounding
        </h1>
      </div>

      <div className="flex-1 overflow-y-auto p-6" ref={scrollRef}>
        <div className="max-w-4xl mx-auto space-y-12 pb-24">
          {results.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-neutral-500 pt-20">
              <SearchIcon className="w-16 h-16 mb-4 opacity-20" />
              <p>Ask anything. I have access to real-time Google Search data.</p>
            </div>
          ) : (
            results.map((res, i) => (
              <div key={i} className="space-y-6">
                <h2 className="text-xl font-medium text-white">{res.query}</h2>
                <div className="markdown-body prose prose-invert max-w-none">
                  <Markdown>{res.answer}</Markdown>
                </div>
                {res.links.length > 0 && (
                  <div className="mt-4 p-4 rounded-xl bg-neutral-800/40 border border-neutral-800">
                    <h3 className="text-sm font-semibold text-neutral-300 uppercase tracking-wider mb-3">Sources</h3>
                    <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {res.links.map((link, j) => (
                        <li key={j}>
                          <a 
                            href={link.uri} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 text-sm text-neutral-400 hover:text-white transition-colors"
                          >
                            <ExternalLink className="w-3 h-3 flex-shrink-0" />
                            <span className="truncate">{link.title || link.uri}</span>
                          </a>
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
              <span>Searching the web...</span>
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
              placeholder="E.g., What are the latest news in AI today?"
              className="flex-1 border-0 bg-transparent focus-visible:ring-0 px-6 py-6"
            />
            <Button 
              type="submit" 
              size="icon"
              disabled={!prompt.trim() || isSearching}
              className="absolute right-2 rounded-xl bg-white text-black hover:bg-neutral-200 h-10 w-10 disabled:opacity-50"
            >
              <SearchIcon className="w-4 h-4" />
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
