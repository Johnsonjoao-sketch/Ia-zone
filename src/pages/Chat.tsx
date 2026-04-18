import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../components/AuthProvider';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, orderBy, onSnapshot, addDoc, serverTimestamp, getDocs } from 'firebase/firestore';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card } from '../components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { getGeminiClient } from '../lib/gemini';
import Markdown from 'react-markdown';
import { Send, Plus, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';

export function Chat() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<any[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [inputText, setInputText] = useState('');
  const [modelType, setModelType] = useState('gemini-3-flash-preview');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'chatSessions'),
      where('authorUid', '==', user.uid),
      orderBy('updatedAt', 'desc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setSessions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'chatSessions'));
    return unsubscribe;
  }, [user]);

  useEffect(() => {
    if (!user || !activeSessionId) return;
    const q = query(
      collection(db, 'chatMessages'),
      where('sessionId', '==', activeSessionId),
      orderBy('createdAt', 'asc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setMessages(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'chatMessages'));
    return unsubscribe;
  }, [user, activeSessionId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const createSession = async () => {
    if (!user) return;
    try {
      const docRef = await addDoc(collection(db, 'chatSessions'), {
        authorUid: user.uid,
        title: 'New Chat',
        systemInstruction: 'You are a helpful AI assistant.',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      setActiveSessionId(docRef.id);
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'chatSessions');
    }
  };

  const handleSend = async () => {
    if (!inputText.trim() || !user) return;
    
    let sessionId = activeSessionId;
    if (!sessionId) {
      const docRef = await addDoc(collection(db, 'chatSessions'), {
        authorUid: user.uid,
        title: inputText.slice(0, 40) + '...',
        systemInstruction: 'You are a helpful AI assistant.',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      sessionId = docRef.id;
      setActiveSessionId(sessionId);
    }

    const userMessage = inputText;
    setInputText('');

    try {
      await addDoc(collection(db, 'chatMessages'), {
        authorUid: user.uid,
        sessionId,
        role: 'user',
        text: userMessage,
        createdAt: serverTimestamp()
      });

      setIsTyping(true);

      const ai = getGeminiClient();
      
      // Load history
      const q = query(collection(db, 'chatMessages'), where('sessionId', '==', sessionId), orderBy('createdAt', 'asc'));
      const histSnap = await getDocs(q);
      const historyMsg = histSnap.docs.map(d => d.data());
      
      // We'll just pass contents since `ai.chats.create` needs history in specific format if we use it, 
      // but since we keep logic clean, let's just use generateContent with concatenated history, or we can use chats.create.
      // Using chat.sendMessage for simplicity although it lacks a straightforward initialize from history API in this snippet, 
      // wait, we can just send contents array to generateContent.
      
      const contents = historyMsg.map(m => ({
        role: m.role,
        parts: [{ text: m.text }]
      }));
      // add latest message
      if (!contents.find(m => m.parts[0].text === userMessage)) {
         contents.push({ role: 'user', parts: [{ text: userMessage }] });
      }

      const response = await ai.models.generateContent({
        model: modelType,
        contents,
        config: { systemInstruction: 'You are a helpful AI assistant.' }
      });

      await addDoc(collection(db, 'chatMessages'), {
        authorUid: user.uid,
        sessionId,
        role: 'model',
        text: response.text || '',
        createdAt: serverTimestamp()
      });
    } catch (e: any) {
      toast.error('Failed to send message: ' + e.message);
      console.error(e);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="flex h-full w-full bg-neutral-900 border-l border-neutral-800">
      {/* History Sidebar */}
      <div className="w-64 border-r border-neutral-800 bg-neutral-900/50 flex flex-col p-4">
        <Button onClick={createSession} className="w-full justify-start mb-4" variant="outline">
          <Plus className="w-4 h-4 mr-2" /> New Chat
        </Button>
        <div className="flex-1 overflow-y-auto space-y-2">
          {sessions.map(s => (
            <button
              key={s.id}
              onClick={() => setActiveSessionId(s.id)}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2 truncate transition-colors ${activeSessionId === s.id ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:bg-neutral-800 hover:text-white'}`}
            >
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span className="truncate">{s.title}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col items-center">
        <div className="w-full max-w-4xl p-4 flex justify-end">
          <Select value={modelType} onValueChange={setModelType}>
            <SelectTrigger className="w-[200px] bg-neutral-950 border-neutral-800">
              <SelectValue placeholder="Select model" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="gemini-3.1-pro-preview">Gemini 3.1 Pro (Complex)</SelectItem>
              <SelectItem value="gemini-3-flash-preview">Gemini 3.0 Flash (General)</SelectItem>
              <SelectItem value="gemini-3.1-flash-lite-preview">Gemini Flash Lite (Fast)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex-1 w-full max-w-4xl overflow-y-auto p-4 space-y-6">
          {messages.length === 0 && !isTyping ? (
            <div className="h-full flex flex-col items-center justify-center text-neutral-500">
              <MessageSquare className="w-12 h-12 mb-4 opacity-50" />
              <p>Start a new conversation</p>
            </div>
          ) : (
             messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] rounded-2xl px-5 py-3 ${m.role === 'user' ? 'bg-neutral-800 text-neutral-100' : 'bg-transparent text-neutral-300'}`}>
                  {m.role === 'model' && <div className="font-semibold text-xs text-neutral-500 uppercase tracking-wider mb-2">Gemini</div>}
                  <div className="markdown-body prose prose-invert max-w-none text-sm leading-relaxed">
                    <Markdown>{m.text}</Markdown>
                  </div>
                </div>
              </div>
            ))
          )}
          {isTyping && (
             <div className="flex justify-start">
               <div className="bg-transparent text-neutral-500 px-5 py-3 text-sm flex items-center gap-2">
                 <div className="w-2 h-2 bg-neutral-500 rounded-full animate-bounce" />
                 <div className="w-2 h-2 bg-neutral-500 rounded-full animate-bounce delay-100" />
                 <div className="w-2 h-2 bg-neutral-500 rounded-full animate-bounce delay-200" />
               </div>
             </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="p-4 w-full max-w-4xl">
          <form 
            onSubmit={(e) => { e.preventDefault(); handleSend(); }}
            className="relative flex items-center bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden focus-within:ring-1 focus-within:ring-white transition-all shadow-xl"
          >
            <Input
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              placeholder="Message Gemini..."
              className="flex-1 border-0 bg-transparent focus-visible:ring-0 px-6 py-6"
            />
            <Button 
              type="submit" 
              size="icon"
              disabled={!inputText.trim() || isTyping}
              className="absolute right-2 rounded-xl bg-white text-black hover:bg-neutral-200 h-10 w-10 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </Button>
          </form>
          <div className="text-center mt-3 text-xs text-neutral-600">
            AI can make mistakes. Check important info.
          </div>
        </div>
      </div>
    </div>
  );
}
