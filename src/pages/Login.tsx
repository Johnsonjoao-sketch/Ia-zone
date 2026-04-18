import { useAuth } from '../components/AuthProvider';
import { Button } from '../components/ui/button';
import { Navigate } from 'react-router-dom';
import { Sparkles } from 'lucide-react';

export function Login() {
  const { user, signIn, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black">
        <div className="w-8 h-8 border-4 border-neutral-800 border-t-white rounded-full animate-spin" />
      </div>
    );
  }

  if (user) {
    return <Navigate to="/chat" replace />;
  }

  return (
    <div className="min-h-screen flex flex-col pt-[20vh] items-center bg-[#050505] text-white">
      <div className="text-center max-w-md w-full px-6 flex flex-col items-center">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-neutral-800 to-neutral-900 border border-neutral-800 flex items-center justify-center mb-8 shadow-2xl">
          <Sparkles className="w-8 h-8 text-neutral-300" />
        </div>
        <h1 className="text-4xl font-semibold tracking-tight mb-3">IA Universal</h1>
        <p className="text-neutral-400 text-sm mb-12">
          Your all-in-one AI workspace. Chat, generate images, write music, create video, and interact via real-time voice.
        </p>
        
        <Button 
          size="lg" 
          onClick={signIn}
          className="w-full bg-white text-black hover:bg-neutral-200"
        >
          <img src="https://www.gstatic.com/mobilesdk/250721_mobilesdk/mono_firebase_dark.svg" alt="Google" className="w-5 h-5 mr-2 invert" />
          Sign in with Google
        </Button>
      </div>
    </div>
  );
}
