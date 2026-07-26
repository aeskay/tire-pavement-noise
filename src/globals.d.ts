export {};

declare global {
  interface Window {
    electronAPI: {
      openProject: () => Promise<{ filePath: string; data: string } | null>;
      saveProject: (data: string, filePath?: string) => Promise<string | null>;
      openRawFile: () => Promise<{ filePath: string; data: string } | null>;
      openRawFiles: () => Promise<{ filePath: string; data: string }[]>;
      openAudioFile: () => Promise<string | null>;
      transcribeAudio: (params: {
        filePath: string;
        apiKey: string;
        language: string;
        provider: string;
      }) => Promise<{ text: string }>;
      onTranscribeProgress: (cb: (data: { phase: string; percent: number; label: string }) => void) => void;
      removeTranscribeProgress: () => void;
    };
  }
}
