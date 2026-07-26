import React, { useState } from 'react';
import { ProjectProvider, useProject } from './store/ProjectContext';
import { Toolbar } from './components/Toolbar';
import { Landing } from './components/Landing';
import { Dashboard } from './components/Dashboard';
import { Transcriber } from './components/Transcriber';

type AppMode = 'tpin' | 'transcribe';

export const AppModeContext = React.createContext<{
  mode: AppMode;
  setMode: (mode: AppMode) => void;
}>({ mode: 'tpin', setMode: () => {} });

const MainView: React.FC = () => {
  const { project } = useProject();
  const { mode } = React.useContext(AppModeContext);

  const isProjectActive = project.rtaFiles.length > 0 || project.splLogData;

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      <Toolbar />
      <div className="flex-1 overflow-auto bg-slate-50">
        {mode === 'tpin' ? (
          isProjectActive ? <Dashboard /> : <Landing />
        ) : (
          <Transcriber />
        )}
      </div>
    </div>
  );
};

function App() {
  const [mode, setMode] = useState<AppMode>('tpin');

  return (
    <AppModeContext.Provider value={{ mode, setMode }}>
      <ProjectProvider>
        <MainView />
      </ProjectProvider>
    </AppModeContext.Provider>
  );
}

export default App;
