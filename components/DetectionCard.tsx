
import React from 'react';
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { DetectionResult } from '../types';

interface Props {
  result: DetectionResult;
}

const DetectionCard: React.FC<Props> = ({ result }) => {
  const isSuspicious = result.isSuspicious;
  const timeStr = new Date(result.timestamp).toLocaleTimeString();

  return (
    <div className={`p-5 rounded-xl transition-all duration-300 transform hover:scale-[1.02] glass ${isSuspicious ? 'border-red-500/50 bg-red-500/5 danger-glow' : 'border-slate-700'}`}>
      <div className="flex justify-between items-start mb-3">
        <div className="flex items-center gap-2">
          {isSuspicious ? (
            <AlertTriangle className="w-5 h-5 text-red-500" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          )}
          <span className={`font-bold ${isSuspicious ? 'text-red-400' : 'text-emerald-400'}`}>
            {result.category}
          </span>
        </div>
        <div className="flex items-center gap-1 text-slate-500 text-xs">
          <Clock className="w-3 h-3" />
          {timeStr}
        </div>
      </div>

      <p className="text-sm text-slate-200 line-clamp-2 italic mb-3">
        "{result.transcription}"
      </p>

      <div className="flex justify-between items-end">
        <div className="flex-1 mr-4">
          <div className="flex justify-between text-xs mb-1 font-medium">
            <span className="text-slate-400 uppercase">Threat Probability</span>
            <span className={isSuspicious ? 'text-red-400' : 'text-emerald-400'}>
              {(result.confidence * 100).toFixed(0)}%
            </span>
          </div>
          <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
            <div 
              className={`h-full transition-all duration-1000 ${isSuspicious ? 'bg-red-500' : 'bg-emerald-500'}`}
              style={{ width: `${result.confidence * 100}%` }}
            />
          </div>
        </div>
        <div className="text-[10px] uppercase font-bold text-slate-500 bg-slate-800 px-2 py-1 rounded">
          ID: {result.id.slice(0, 6)}
        </div>
      </div>
      
      {isSuspicious && (
        <div className="mt-4 p-2 bg-red-950/30 border border-red-900/50 rounded text-xs text-red-200">
          <span className="font-bold">Reason:</span> {result.reason}
        </div>
      )}
    </div>
  );
};

export default DetectionCard;
