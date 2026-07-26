import React from 'react';
import { useProject } from '../store/ProjectContext';
import { FileUp } from 'lucide-react';

export const Landing: React.FC = () => {
  const { loadRTAFile, loadSPLFile } = useProject();

  const readFiles = (files: FileList, loader: (name: string, content: string) => void) => {
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (re) => loader(file.name, re.target?.result as string);
      reader.readAsText(file);
    });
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
      input.onchange = (e: any) => readFiles(e.target.files, loadRTAFile);
      input.click();
    }
  };

  const handleOpenSPL = async () => {
    if (window.electronAPI) {
      const result = await window.electronAPI.openRawFile();
      if (result) loadSPLFile(result.filePath, result.data);
    } else {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.txt';
      input.onchange = (e: any) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (re) => loadSPLFile(file.name, re.target?.result as string);
        reader.readAsText(file);
      };
      input.click();
    }
  };

  return (
    <div className="flex flex-col items-center justify-center h-[calc(100vh-64px)] bg-slate-50 text-slate-800">
      <h2 className="text-4xl font-bold mb-4">Welcome to TPIN Analyzer</h2>
      <p className="text-lg text-slate-600 mb-12">
        Load your REW export files to begin analysis. You can load multiple RTA files at once.
      </p>

      <div className="flex space-x-8">
        <button
          onClick={handleOpenRTA}
          className="flex flex-col items-center justify-center p-8 bg-white border border-slate-200 rounded-xl shadow-sm hover:shadow-md hover:border-blue-400 transition-all group w-64 h-64"
        >
          <div className="bg-blue-100 p-4 rounded-full mb-4 group-hover:scale-110 transition-transform">
            <FileUp size={48} className="text-blue-600" />
          </div>
          <span className="text-xl font-semibold">Load RTA File(s)</span>
          <span className="text-sm text-slate-500 text-center mt-2">
            1/3 Octave frequency spectrum (.txt)<br />
            <span className="text-blue-500 font-medium">Supports multiple files</span>
          </span>
        </button>

        <button
          onClick={handleOpenSPL}
          className="flex flex-col items-center justify-center p-8 bg-white border border-slate-200 rounded-xl shadow-sm hover:shadow-md hover:border-teal-400 transition-all group w-64 h-64"
        >
          <div className="bg-teal-100 p-4 rounded-full mb-4 group-hover:scale-110 transition-transform">
            <FileUp size={48} className="text-teal-600" />
          </div>
          <span className="text-xl font-semibold">Load SPL Log</span>
          <span className="text-sm text-slate-500 text-center mt-2">
            Time-series SPL data (.txt)
          </span>
        </button>
      </div>
    </div>
  );
};
