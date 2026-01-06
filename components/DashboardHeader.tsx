
import React from 'react';
import { ShieldAlert, Activity, Settings, Database } from 'lucide-react';

interface HeaderProps {
  status: string;
}

const DashboardHeader: React.FC<HeaderProps> = ({ status }) => {
  return (
    <header className="flex items-center justify-between px-8 py-4 glass border-b border-slate-700/50 sticky top-0 z-50">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-indigo-600 rounded-lg shadow-lg shadow-indigo-500/20">
          <ShieldAlert className="w-6 h-6 text-white" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">S.A.F.E.</h1>
          <p className="text-xs text-slate-400 font-medium">SUSPICIOUS AUDIO FILTERING ENGINE</p>
        </div>
      </div>

      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${status === 'LISTENING' ? 'bg-red-500 animate-pulse' : 'bg-slate-500'}`} />
          <span className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            {status}
          </span>
        </div>
        <div className="flex gap-2">
          <button className="p-2 hover:bg-slate-700 rounded-full transition-colors">
            <Database className="w-5 h-5 text-slate-400" />
          </button>
          <button className="p-2 hover:bg-slate-700 rounded-full transition-colors">
            <Settings className="w-5 h-5 text-slate-400" />
          </button>
        </div>
      </div>
    </header>
  );
};

export default DashboardHeader;
