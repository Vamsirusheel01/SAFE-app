
import { GoogleGenAI, LiveServerMessage, Modality, Type } from '@google/genai';

const SYSTEM_INSTRUCTION = `
You are the SAFE (Suspicious Audio Filtering Engine) core. 
Your task is to analyze real-time audio for signs of fraud, phishing, social engineering, or suspicious behavior.
Provide a JSON-like structured response for every turn.
Analyze for:
1. Urgent language (e.g., "bank account locked", "immediate action required").
2. Requests for sensitive info (SSN, PINs, passwords).
3. Impersonation (IRS, Police, Technical Support).
4. Social engineering tactics.

Output requirements:
- Transcription of the segment.
- Boolean isSuspicious.
- Confidence score (0-1).
- Category: 'Scam', 'Phishing', 'Social Engineering', or 'Normal'.
- Brief reason.
`;

export const createLiveSession = async (
  onResult: (result: any) => void,
  onError: (error: any) => void
) => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const config = {
    model: 'gemini-2.5-flash-native-audio-preview-09-2025',
    config: {
      responseModalities: [Modality.AUDIO],
      systemInstruction: SYSTEM_INSTRUCTION,
      inputAudioTranscription: {},
      outputAudioTranscription: {},
    }
  };

  try {
    const session = await ai.live.connect({
      model: config.model,
      callbacks: {
        onopen: () => console.log('SAFE Live Session Connected'),
        onmessage: async (message: LiveServerMessage) => {
          if (message.serverContent?.turnComplete) {
            // In a production app, we would use function calling or strict JSON schema
            // For this UI, we rely on the transcription and model logic
          }
        },
        onerror: (e) => onError(e),
        onclose: () => console.log('SAFE Live Session Closed'),
      },
      config: config.config
    });
    return session;
  } catch (err) {
    onError(err);
    throw err;
  }
};

// Stateless text-only analysis (FastAPI-like replacement)
export const analyzeText = async (text: string) => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Analyze this text for fraudulent activity and return JSON: "${text}"`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          isSuspicious: { type: Type.BOOLEAN },
          confidence: { type: Type.NUMBER },
          reason: { type: Type.STRING },
          category: { type: Type.STRING }
        },
        required: ['isSuspicious', 'confidence', 'reason', 'category']
      }
    }
  });
  return JSON.parse(response.text || '{}');
};
