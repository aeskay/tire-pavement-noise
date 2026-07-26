import React from 'react';
import { useProject } from '../store/ProjectContext';
import { MultiSpectrumChart, PerFileResultsTable, OverallDBAChart, EnergyContributionChart, TimeSeriesChart } from './Charts';
import { energyAveragedDBA } from '../lib/acousticEngine';

export const Dashboard: React.FC = () => {
  const { project } = useProject();
  const { rtaFiles, splResults, splLogData } = project;

  const hasRTA = rtaFiles.length > 0;

  // Cross-validation: compare energy-averaged RTA dBA vs SPL Leq
  const energyAvg = hasRTA ? energyAveragedDBA(rtaFiles.map((f) => f.results.overallDbA)) : 0;
  const delta = splResults ? Math.abs(energyAvg - splResults.leq) : null;

  return (
    <div className="p-6 bg-slate-50 min-h-[calc(100vh-64px)] overflow-auto text-slate-800">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Cross-Validation Card */}
        {hasRTA && splResults && (
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 flex justify-between items-center">
            <div>
              <h2 className="text-xl font-bold text-slate-800">Cross-Validation</h2>
              <p className="text-sm text-slate-500">Energy-averaged RTA dBA vs SPL Log Leq</p>
            </div>
            <div className="flex space-x-12 text-center">
              <div>
                <p className="text-sm font-semibold text-slate-500 uppercase tracking-wide">RTA Leq ({rtaFiles.length} files)</p>
                <p className="text-2xl font-bold">{energyAvg.toFixed(2)} <span className="text-sm font-normal text-slate-400">dBA</span></p>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-500 uppercase tracking-wide">SPL Log Leq</p>
                <p className="text-2xl font-bold">{splResults.leq.toFixed(2)} <span className="text-sm font-normal text-slate-400">dB</span></p>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-500 uppercase tracking-wide">Delta</p>
                <p className={`text-2xl font-bold ${delta! > 1.0 ? 'text-red-500' : 'text-green-500'}`}>
                  {delta!.toFixed(2)} <span className="text-sm font-normal">dB</span>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 1. Octave Band Spectrum — multi-line A-weighted */}
        {hasRTA && <MultiSpectrumChart />}

        {/* 2. Per-File Band Results Table */}
        {hasRTA && <PerFileResultsTable />}

        {/* 3. Overall dBA Summary + Energy Average */}
        {hasRTA && <OverallDBAChart />}

        {/* SPL Time Series (if loaded) */}
        {splLogData && (
          <div className="space-y-4">
            <TimeSeriesChart />
            {splResults && (
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <h3 className="text-lg font-semibold mb-4">SPL Log Statistics</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: 'Leq', value: splResults.leq },
                    { label: 'Lmax', value: splResults.lmax },
                    { label: 'Lmin', value: splResults.lmin },
                    { label: 'L10 (Peak)', value: splResults.l10 },
                    { label: 'L90 (Background)', value: splResults.l90 },
                  ].map(({ label, value }) => (
                    <div key={label} className="p-4 bg-slate-50 rounded-lg">
                      <p className="text-sm text-slate-500">{label}</p>
                      <p className="text-xl font-bold">{value.toFixed(2)} dB</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 4. Energy Contribution — bottom, shows for the first file by default */}
        {hasRTA && <EnergyContributionChart />}

      </div>
    </div>
  );
};
