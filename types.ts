
export enum AnalysisStatus {
  IDLE = 'IDLE',
  LISTENING = 'LISTENING',
  ANALYZING = 'ANALYZING',
  ERROR = 'ERROR'
}

export interface DetectionResult {
  id: string;
  timestamp: number;
  transcription: string;
  isSuspicious: boolean;
  confidence: number;
  reason: string;
  category: 'Scam' | 'Phishing' | 'Social Engineering' | 'Normal';
}

export interface LogEntry extends DetectionResult {
  metadata: {
    duration: number;
  };
}
