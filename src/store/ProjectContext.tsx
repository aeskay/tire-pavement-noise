import React, { createContext, useContext, useState, type ReactNode } from 'react';
import { type SPLLogData, parseRTA, parseSPLLog, type RTAMetadata } from '../lib/parsers';
import { processRTAData, processSPLLogData, computeAverageRTA, type BandResult, type SPLLogResult } from '../lib/acousticEngine';

export interface ChartAxisSettings {
  yMin: string;
  yMax: string;
  yInterval: string;
  xMin: string;
  xMax: string;
}

const DEFAULT_CHART_SETTINGS: ChartAxisSettings = {
  yMin: '', yMax: '', yInterval: '', xMin: '', xMax: '',
};

export interface RTAFileEntry {
  id: string;
  fileName: string;
  metadata: RTAMetadata;
  data: { f: number; spl: number }[];
  results: { bands: BandResult[]; overallDbA: number };
}

export interface TPINProject {
  rtaFiles: RTAFileEntry[];
  splLogData: SPLLogData | null;
  notes: string;
  analysisRange: 'obsi' | 'full';
  splFileName: string | null;
  splResults: SPLLogResult | null;
  spectrumChartSettings: ChartAxisSettings;
  overallDBAChartSettings: ChartAxisSettings;
  energyContributionChartSettings: ChartAxisSettings;
}

interface ProjectContextType {
  project: TPINProject;
  setNotes: (notes: string) => void;
  setAnalysisRange: (range: 'obsi' | 'full') => void;
  loadRTAFile: (fileName: string, content: string) => void;
  removeRTAFile: (id: string) => void;
  loadSPLFile: (fileName: string, content: string) => void;
  loadProject: (projectData: TPINProject) => void;
  resetProject: () => void;
  setSpectrumChartSettings: (settings: ChartAxisSettings) => void;
  setOverallDBAChartSettings: (settings: ChartAxisSettings) => void;
  setEnergyContributionChartSettings: (settings: ChartAxisSettings) => void;
  generateAverageFile: () => void;
}

const defaultProject: TPINProject = {
  rtaFiles: [],
  splLogData: null,
  notes: '',
  analysisRange: 'obsi',
  splFileName: null,
  splResults: null,
  spectrumChartSettings: DEFAULT_CHART_SETTINGS,
  overallDBAChartSettings: DEFAULT_CHART_SETTINGS,
  energyContributionChartSettings: DEFAULT_CHART_SETTINGS,
};

const ProjectContext = createContext<ProjectContextType | undefined>(undefined);

export const ProjectProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [project, setProject] = useState<TPINProject>(defaultProject);

  const setNotes = (notes: string) => {
    setProject((prev) => ({ ...prev, notes }));
  };

  const setAnalysisRange = (range: 'obsi' | 'full') => {
    setProject((prev) => ({
      ...prev,
      analysisRange: range,
      rtaFiles: prev.rtaFiles.map((f) => ({
        ...f,
        results: processRTAData(f.data, range),
      })),
    }));
  };

  const loadRTAFile = (fileName: string, content: string) => {
    try {
      const parsed = parseRTA(content);
      // Extract just the filename from a full path (works for both / and \ separators)
      const displayName = fileName.split(/[\\/]/).pop() || fileName;
      setProject((prev) => {
        const results = processRTAData(parsed.data, prev.analysisRange);
        const id = `rta-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        return {
          ...prev,
          rtaFiles: [
            ...prev.rtaFiles,
            {
              id,
              fileName: displayName,
              metadata: parsed.metadata,
              data: parsed.data,
              results,
            },
          ],
        };
      });
    } catch (e) {
      console.error('Failed to parse RTA file', e);
      alert('Failed to parse RTA file. Check format.');
    }
  };

  const removeRTAFile = (id: string) => {
    setProject((prev) => ({
      ...prev,
      rtaFiles: prev.rtaFiles.filter((f) => f.id !== id),
    }));
  };

  const generateAverageFile = () => {
    setProject((prev) => {
      // Don't include previous averages in the new average
      const rawFiles = prev.rtaFiles.filter(f => !f.id.startsWith('avg-'));
      if (rawFiles.length === 0) return prev;

      const avgData = computeAverageRTA(rawFiles);
      const results = processRTAData(avgData, prev.analysisRange);

      const newFile: RTAFileEntry = {
        id: `avg-${Date.now()}`,
        fileName: 'AVERAGE.txt',
        metadata: { isOneThirdOctave: true, generated: true },
        data: avgData,
        results,
      };

      // Remove any existing averages to prevent duplicates, then add the new one
      const withoutAverages = prev.rtaFiles.filter(f => !f.id.startsWith('avg-'));
      return {
        ...prev,
        rtaFiles: [...withoutAverages, newFile],
      };
    });
  };

  const loadSPLFile = (fileName: string, content: string) => {
    try {
      const parsed = parseSPLLog(content);
      const results = processSPLLogData(parsed.data);
      setProject((prev) => ({
        ...prev,
        splFileName: fileName,
        splLogData: parsed,
        splResults: results,
      }));
    } catch (e) {
      console.error('Failed to parse SPL file', e);
      alert('Failed to parse SPL file. Check format.');
    }
  };

  const loadProject = (projectData: TPINProject) => {
    // Merge with defaults so older saves missing new fields load safely
    const merged = { ...defaultProject, ...projectData };

    // Always re-calculate results on load! 
    // This guarantees that old save files are instantly upgraded to use the 
    // newest mathematical constants (like the +2.0598 A-weighting refinement)
    if (merged.rtaFiles) {
      merged.rtaFiles = merged.rtaFiles.map(f => ({
        ...f,
        results: processRTAData(f.data, merged.analysisRange)
      }));
    }

    setProject(merged);
  };

  const resetProject = () => {
    setProject(defaultProject);
  };

  const setSpectrumChartSettings = (settings: ChartAxisSettings) => {
    setProject((prev) => ({ ...prev, spectrumChartSettings: settings }));
  };

  const setOverallDBAChartSettings = (settings: ChartAxisSettings) => {
    setProject((prev) => ({ ...prev, overallDBAChartSettings: settings }));
  };

  const setEnergyContributionChartSettings = (settings: ChartAxisSettings) => {
    setProject((prev) => ({ ...prev, energyContributionChartSettings: settings }));
  };

  return (
    <ProjectContext.Provider value={{
      project, setNotes, setAnalysisRange, loadRTAFile, removeRTAFile,
      loadSPLFile, loadProject, resetProject, setSpectrumChartSettings,
      setOverallDBAChartSettings, setEnergyContributionChartSettings, generateAverageFile
    }}>
      {children}
    </ProjectContext.Provider>
  );
};

export const useProject = () => {
  const context = useContext(ProjectContext);
  if (context === undefined) {
    throw new Error('useProject must be used within a ProjectProvider');
  }
  return context;
};
