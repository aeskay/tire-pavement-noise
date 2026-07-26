import React, { useState, useContext } from 'react';
import { useProject } from '../store/ProjectContext';
import { AppModeContext } from '../App';
import { Save, FolderOpen, FilePlus, SaveAll, FileUp, Menu, Mic, Activity } from 'lucide-react';

export const Toolbar: React.FC = () => {
  const { project, loadProject, resetProject, setNotes, setAnalysisRange, loadRTAFile, loadSPLFile } = useProject();
  const { mode, setMode } = useContext(AppModeContext);
  const [currentFilePath, setCurrentFilePath] = useState<string | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const handleOpen = async () => {
    try {
      if (window.electronAPI) {
        const result = await window.electronAPI.openProject();
        if (result) {
          const data = JSON.parse(result.data);
          loadProject(data);
          setCurrentFilePath(result.filePath);
        }
      } else {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.tpnproj';
        input.onchange = (e: any) => {
          const file = e.target.files[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = (re) => {
            const data = JSON.parse(re.target?.result as string);
            loadProject(data);
            setCurrentFilePath(file.name);
          };
          reader.readAsText(file);
        };
        input.click();
      }
    } catch (e) {
      console.error('Failed to open project', e);
      alert('Failed to load project file');
    }
  };

  const handleSave = async (saveAs: boolean = false) => {
    try {
      const data = JSON.stringify(project);
      if (window.electronAPI) {
        const targetPath = saveAs ? undefined : (currentFilePath || undefined);
        const newPath = await window.electronAPI.saveProject(data, targetPath);
        if (newPath) {
          setCurrentFilePath(newPath);
        }
      } else {
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = currentFilePath || 'project.tpnproj';
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (e) {
      console.error('Failed to save project', e);
      alert('Failed to save project');
    }
  };

  const handleOpenRTA = async () => {
    if (window.electronAPI) {
      const results = await window.electronAPI.openRawFiles();
      for (const result of results) {
        loadRTAFile(result.filePath, result.data);
      }
    } else {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.txt';
      input.multiple = true;
      input.onchange = (e: any) => {
        Array.from(e.target.files as FileList).forEach((file: File) => {
          const reader = new FileReader();
          reader.onload = (re) => loadRTAFile(file.name, re.target?.result as string);
          reader.readAsText(file);
        });
      };
      input.click();
    }
  };

  const handleOpenSPL = async () => {
    if (window.electronAPI) {
      const result = await window.electronAPI.openRawFile();
      if (result) {
        loadSPLFile(result.filePath, result.data);
      }
    } else {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.txt';
      input.onchange = (e: any) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (re) => {
          loadSPLFile(file.name, re.target?.result as string);
        };
        reader.readAsText(file);
      };
      input.click();
    }
  };

  const handleNew = () => {
    if (confirm('Are you sure you want to create a new project? Unsaved changes will be lost.')) {
      resetProject();
      setCurrentFilePath(null);
    }
  };

  return (
    <div className="bg-slate-900 text-white p-4 flex items-center justify-between shadow-md relative z-50">
      <div className="flex items-center space-x-4">
        {/* App Switcher Menu */}
        <div className="relative">
          <button 
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className="p-2 hover:bg-slate-800 rounded-md transition-colors flex items-center justify-center"
          >
            <Menu size={20} />
          </button>
          
          {isMenuOpen && (
            <div className="absolute top-10 left-0 w-56 bg-slate-800 rounded-md shadow-lg border border-slate-700 py-1 flex flex-col">
              <button 
                onClick={() => { setMode('tpin'); setIsMenuOpen(false); }}
                className={`flex items-center space-x-3 px-4 py-2 hover:bg-slate-700 ${mode === 'tpin' ? 'bg-slate-700 text-blue-400' : 'text-slate-200'}`}
              >
                <Activity size={16} />
                <span>TPIN Analyzer</span>
              </button>
              <button 
                onClick={() => { setMode('transcribe'); setIsMenuOpen(false); }}
                className={`flex items-center space-x-3 px-4 py-2 hover:bg-slate-700 ${mode === 'transcribe' ? 'bg-slate-700 text-blue-400' : 'text-slate-200'}`}
              >
                <Mic size={16} />
                <span>Audio Transcriber</span>
              </button>
            </div>
          )}
        </div>

        <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-teal-400">
          {mode === 'tpin' ? 'TPIN Analyzer' : 'Audio Transcriber'}
        </h1>
        <div className="h-6 w-px bg-slate-700 mx-2"></div>
        
        {mode === 'tpin' && (
          <>
            <button onClick={handleNew} className="flex items-center space-x-2 hover:text-blue-400 transition-colors">
              <FilePlus size={18} />
              <span>New</span>
            </button>
            <button onClick={handleOpen} className="flex items-center space-x-2 hover:text-blue-400 transition-colors">
              <FolderOpen size={18} />
              <span>Open</span>
            </button>
            <button onClick={handleOpenRTA} className="flex items-center space-x-2 text-slate-300 hover:text-blue-400 transition-colors">
              <FileUp size={18} />
              <span>Import RTA</span>
              {project.rtaFiles.length > 0 && (
                <span className="ml-1 bg-blue-600 text-white text-xs font-bold px-1.5 py-0.5 rounded-full">
                  {project.rtaFiles.length}
                </span>
              )}
            </button>
            <button onClick={handleOpenSPL} className="flex items-center space-x-2 text-slate-300 hover:text-blue-400 transition-colors">
              <FileUp size={18} />
              <span>Import SPL</span>
            </button>
            <button onClick={() => handleSave(false)} className="flex items-center space-x-2 hover:text-blue-400 transition-colors">
              <Save size={18} />
              <span>Save</span>
            </button>
            <button onClick={() => handleSave(true)} className="flex items-center space-x-2 hover:text-blue-400 transition-colors">
              <SaveAll size={18} />
              <span>Save As</span>
            </button>
          </>
        )}
      </div>

      <div className="flex items-center space-x-4 flex-1 justify-end">
        {mode === 'tpin' && (
          <>
            <div className="flex items-center space-x-2 mr-4">
          <span className="text-sm text-slate-400 whitespace-nowrap">Analysis Range:</span>
          <select
            value={project.analysisRange}
            onChange={(e) => setAnalysisRange(e.target.value as 'obsi' | 'full')}
            className="bg-slate-800 text-white border border-slate-700 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-500"
          >
            <option value="obsi">OBSI Standard (400–5000 Hz)</option>
            <option value="full">Full Spectrum (20–20000 Hz)</option>
          </select>
        </div>
        <span className="text-sm text-slate-400">Notes:</span>
        <input
          type="text"
          value={project.notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Mic distance, tire type, speed..."
          className="bg-slate-800 text-white border border-slate-700 rounded px-3 py-1 w-1/3 focus:outline-none focus:border-blue-500"
        />
        </>
        )}
      </div>
    </div>
  );
};
