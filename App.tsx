import React, { useState, useMemo } from 'react';
// FIX: Changed to a named import to resolve the "no default export" error.
import { ControlPanel } from './components/ControlPanel';
import Visualizer from './components/Visualizer';
import StatsPanel from './components/StatsPanel';
import { getSimulation } from './services/caEngine';
import { PaletteType, ModelType } from './types';

const App: React.FC = () => {
  // State
  const [model, setModel] = useState<ModelType>(ModelType.ECA);
  const [rule, setRule] = useState<number>(30); // Default Rule 30
  const [width, setWidth] = useState<number>(1000); // Default Width 1000
  const [steps, setSteps] = useState<number>(1000); // Default Steps 1000
  const [density, setDensity] = useState<number>(0.5); // Initial row density
  const [probability, setProbability] = useState<number>(0.645); // Model evolution probability (DP/Isotropic)
  const [palette, setPalette] = useState<PaletteType>(PaletteType.RANDOM);

  // Memoize simulation result to avoid re-calculating on palette changes or re-renders
  const simulationData = useMemo(() => {
    return getSimulation({ 
      model,
      rule, 
      width, 
      steps, 
      density,
      probability
    });
  }, [model, rule, width, steps, density, probability]);

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-gray-950 text-gray-100 font-sans">
      {/* Header */}
      <header className="flex-none h-14 border-b border-gray-800 flex items-center px-6 bg-gray-900 shadow-sm z-10">
        <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-teal-400 to-blue-500">
          ECA Percolation Visualizer
        </h1>
        <div className="ml-auto text-xs text-gray-500 hidden sm:block">
          Cellular Automata Phase Transitions & Criticality Analysis
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col md:flex-row overflow-hidden">
        
        {/* Left Sidebar - Controls */}
        <aside className="w-full md:w-80 flex-none p-4 overflow-y-auto border-r border-gray-800 bg-gray-900/50">
          <ControlPanel 
            model={model} setModel={setModel}
            rule={rule} setRule={setRule}
            width={width} setWidth={setWidth}
            steps={steps} setSteps={setSteps}
            density={density} setDensity={setDensity}
            probability={probability} setProbability={setProbability}
            palette={palette} setPalette={setPalette}
          />
        </aside>

        {/* Center - Visualizer */}
        <section className="flex-1 p-4 flex flex-col min-w-0 bg-gray-900 relative">
          <Visualizer data={simulationData} palette={palette} />
        </section>

        {/* Right Sidebar - Stats */}
        <aside className="w-full md:w-96 flex-none p-4 flex flex-col border-l border-gray-800 bg-gray-900/50 overflow-hidden">
          <StatsPanel stats={simulationData.clusterStats} />
        </aside>

      </main>
    </div>
  );
};

export default App;
