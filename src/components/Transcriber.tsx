import React, { useState } from 'react';
import { FolderOpen, FileAudio, Settings, FileText, CheckCircle2, PlayCircle, Loader2, Download } from 'lucide-react';

interface AudioFileInfo {
  filePath: string;
  name: string;
}

export const Transcriber: React.FC = () => {
  const [audioFile, setAudioFile] = useState<AudioFileInfo | null>(null);
  const [language, setLanguage] = useState<string>('en');
  const [provider, setProvider] = useState<string>(() => localStorage.getItem('tpin_transcriber_provider') || 'groq');
  const [apiKey, setApiKey] = useState<string>(() => localStorage.getItem('tpin_transcriber_apiKey') || '');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcription, setTranscription] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ label: string; percent: number }>({ label: '', percent: 0 });

  React.useEffect(() => {
    if (!window.electronAPI) return;
    window.electronAPI.onTranscribeProgress((data: { label: string; percent: number }) => {
      setProgress({ label: data.label, percent: data.percent });
    });
    return () => window.electronAPI.removeTranscribeProgress();
  }, []);

  React.useEffect(() => {
    localStorage.setItem('tpin_transcriber_provider', provider);
    localStorage.setItem('tpin_transcriber_apiKey', apiKey);
  }, [provider, apiKey]);

  const handleSelectFile = async () => {
    if (window.electronAPI) {
      const filePath = await window.electronAPI.openAudioFile();
      if (filePath) {
        const name = filePath.split('\\').pop() || filePath.split('/').pop() || filePath;
        setAudioFile({ filePath, name });
        setTranscription(null);
      }
    } else {
      alert('Audio transcription requires the Desktop app.');
    }
  };

  const handleTranscribe = async () => {
    if (!audioFile) return;
    if (!apiKey) {
      alert(`Please enter your ${provider === 'groq' ? 'Groq' : 'OpenAI'} API key.`);
      return;
    }

    setIsTranscribing(true);
    setProgress({ label: 'Starting...', percent: 0 });

    try {
      const result = await window.electronAPI.transcribeAudio({
        filePath: audioFile.filePath,
        apiKey,
        language,
        provider
      });

      if (result && result.text) {
        setTranscription(result.text);
      } else {
        throw new Error('No transcription returned from API.');
      }
    } catch (e: any) {
      console.error(e);
      alert('Transcription failed: ' + e.message);
    } finally {
      setIsTranscribing(false);
    }
  };

  const copyToClipboard = () => {
    if (transcription) {
      navigator.clipboard.writeText(transcription);
      alert('Copied to clipboard!');
    }
  };

  const exportAsText = () => {
    if (!transcription) return;
    const blob = new Blob([transcription], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${audioFile?.name || 'transcription'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-8 max-w-5xl mx-auto h-full flex flex-col">
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-slate-800 flex items-center space-x-3">
          <FileAudio className="text-blue-500" size={32} />
          <span>Audio Transcriber</span>
        </h2>
        <p className="text-slate-500 mt-2">
          Transcribe audio files using {provider === 'groq' ? 'Groq (free, fast)' : 'OpenAI'} Whisper.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 flex-1 min-h-0">
        {/* Settings Panel */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col space-y-5">
          <h3 className="text-lg font-semibold border-b pb-2 flex items-center space-x-2">
            <Settings size={20} />
            <span>Settings</span>
          </h3>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700">Provider</label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="groq">Groq (100% Free &amp; Fast)</option>
              <option value="openai">OpenAI (Paid)</option>
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700">
              {provider === 'groq' ? 'Groq' : 'OpenAI'} API Key
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={provider === 'groq' ? 'gsk_...' : 'sk-...'}
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-xs text-slate-500">
              {provider === 'groq' ? 'Free key at console.groq.com' : 'Key sent only to OpenAI'}
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700">Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="en">English</option>
              <option value="es">Spanish</option>
              <option value="fr">French</option>
              <option value="de">German</option>
              <option value="">Auto-detect</option>
            </select>
          </div>

          <div className="space-y-2 flex-1">
            <label className="block text-sm font-medium text-slate-700">Audio File</label>
            <button
              onClick={handleSelectFile}
              className="w-full flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-lg py-6 bg-slate-50 hover:bg-slate-100 hover:border-blue-400 transition-colors"
            >
              <FolderOpen size={28} className="text-slate-400" />
              <span className="text-sm text-blue-600 font-medium">Browse for audio file</span>
              <span className="text-xs text-slate-400">MP3, WAV, M4A, FLAC, AAC</span>
            </button>
            {audioFile && (
              <div className="p-2 bg-blue-50 text-blue-700 rounded text-sm flex items-center gap-2">
                <FileAudio size={16} className="shrink-0" />
                <span className="truncate flex-1">{audioFile.name}</span>
              </div>
            )}
          </div>

          <button
            onClick={handleTranscribe}
            disabled={!audioFile || isTranscribing}
            className={`w-full py-3 rounded-md font-medium text-white flex items-center justify-center space-x-2 transition-colors ${!audioFile || isTranscribing ? 'bg-blue-300 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'}`}
          >
            {isTranscribing ? (
              <>
                <Loader2 size={20} className="animate-spin" />
                <span>Transcribing...</span>
              </>
            ) : (
              <>
                <PlayCircle size={20} />
                <span>Start Transcription</span>
              </>
            )}
          </button>
        </div>

        {/* Results Panel */}
        <div className="md:col-span-2 bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col min-h-0">
          <div className="border-b px-6 py-4 flex items-center justify-between bg-slate-50 rounded-t-xl">
            <h3 className="text-lg font-semibold flex items-center space-x-2">
              <FileText size={20} />
              <span>Result</span>
            </h3>
            {transcription && (
              <div className="flex items-center gap-3">
                <button onClick={copyToClipboard} className="text-sm text-blue-600 hover:text-blue-800 font-medium">
                  Copy text
                </button>
                <button onClick={exportAsText} className="text-sm flex items-center gap-1 text-slate-600 hover:text-slate-900 font-medium">
                  <Download size={14} />
                  Export .txt
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 p-6 overflow-auto">
            {isTranscribing ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-6 px-8">
                <Loader2 size={48} className="animate-spin text-blue-500" />
                <div className="w-full max-w-sm space-y-2">
                  <div className="flex justify-between text-sm font-medium">
                    <span className="text-slate-600">{progress.label || 'Working...'}</span>
                    <span className="text-blue-600 font-semibold">{progress.percent}%</span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
                    <div
                      className="bg-blue-500 h-3 rounded-full transition-all duration-700 ease-out"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-400 text-center">Please wait — do not close the app</p>
                </div>
              </div>
            ) : transcription ? (
              <div className="text-slate-700 whitespace-pre-wrap font-sans leading-relaxed text-sm">
                {transcription}
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-400">
                <CheckCircle2 size={48} className="mb-4 opacity-50" />
                <p>Select a file and start transcription to see results here.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
