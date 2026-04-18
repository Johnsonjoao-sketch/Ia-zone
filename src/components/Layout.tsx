import { Outlet, NavLink } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { Button } from './ui/button';
import { 
  MessageSquare, 
  Image as ImageIcon, 
  Video, 
  Music, 
  Mic, 
  Search, 
  MapPin,
  LogOut
} from 'lucide-react';
import { cn } from '../lib/utils';

export function Layout() {
  const { user, signOut } = useAuth();

  const links = [
    { to: '/chat', icon: MessageSquare, label: 'Chat' },
    { to: '/image-gen', icon: ImageIcon, label: 'Image Gen' },
    { to: '/video-gen', icon: Video, label: 'Video Gen' },
    { to: '/music-gen', icon: Music, label: 'Music Gen' },
    { to: '/voice', icon: Mic, label: 'Voice Mode' },
    { to: '/search', icon: Search, label: 'Search' },
    { to: '/maps', icon: MapPin, label: 'Maps' },
  ];

  return (
    <div className="flex h-screen bg-neutral-900 text-neutral-100 font-sans overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 border-r border-neutral-800 bg-neutral-950 flex flex-col">
        <div className="p-4 border-b border-neutral-800">
          <h1 className="text-xl font-bold text-white tracking-tight">IA Universal</h1>
          <p className="text-xs text-neutral-500 mt-1 uppercase tracking-wider">Workspace</p>
        </div>
        
        <nav className="flex-1 overflow-y-auto py-4">
          <ul className="space-y-1 px-2">
            {links.map(link => (
              <li key={link.to}>
                <NavLink 
                  to={link.to}
                  className={({ isActive }) => cn(
                    "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                    isActive ? "bg-neutral-800 text-white" : "text-neutral-400 hover:bg-neutral-800/50 hover:text-neutral-200"
                  )}
                >
                  <link.icon className="w-4 h-4" />
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="p-4 border-t border-neutral-800 flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-neutral-800 flex items-center justify-center overflow-hidden shrink-0">
            {user?.photoURL ? (
              <img src={user.photoURL} alt={user.displayName || 'User'} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <span className="text-xs font-medium text-neutral-400">{user?.displayName?.charAt(0) || 'U'}</span>
            )}
          </div>
          <div className="flex-1 truncate">
            <p className="text-sm font-medium text-white truncate">{user?.displayName}</p>
            <p className="text-xs text-neutral-500 truncate">{user?.email}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={signOut} className="text-neutral-400 hover:text-white shrink-0">
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative overflow-hidden bg-[#0A0A0A]">
        <Outlet />
      </main>
    </div>
  );
}
