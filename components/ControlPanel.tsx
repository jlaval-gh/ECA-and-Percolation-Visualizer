import React, { useState, useEffect } from 'react';
import { PaletteType, ModelType } from '../types';

// --- Helper Component: ECA Rule Visualizer ---
const EcaRuleVisualizer = ({ rule, highlight = -1 }: { rule: number; highlight?: number }) => {
  const bits = Array.from({ length: 8 }, (_, i) => (rule >> (7 - i)) & 1);
  const patterns = Array.from({ length: 8 }, (_, i) => 
    Array.from({ length: 3 }, (_, j) => ((7 - i) >> (2 - j)) & 1)
  );

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-gray-300">Rule Logic</label>
      <div className="p-2 bg-gray-900/50 rounded-lg grid grid-cols-4 gap-2">
        {patterns.map((pattern, i) => (
          <div 
            key={i}
            className={`flex flex-col items-center justify-center p-1 rounded-md transition-all duration-300 aspect-square ${highlight === i ? 'bg-teal-500/30' : 'bg-gray-800/50'}`}
          >
            <div className="flex gap-px">
              {pattern.map((cell, j) => (
                <div key={j} className={`w-2 h-2 rounded-sm ${cell ? 'bg-teal-400' : 'bg-gray-600'}`}></div>
              ))}
            </div>
            <div className="text-gray-500 text-xl leading-none -my-0.5">↓</div>
            <div className={`w-3 h-3 rounded-sm ${bits[i] ? 'bg-teal-400' : 'bg-gray-700'}`}></div>
          </div>
        ))}
      </div>
    </div>
  );
};


// --- Helper Component: How It Works Modal ---
const HowItWorksModal: React.FC<{ model: ModelType; rule: number; onClose: () => void }> = ({ model, rule, onClose }) => {
  const W = 11, T = 4;

  const createInitialAnimState = () => {
    const initialGrid = new Uint8Array(W * T);
    initialGrid[Math.floor(W/2)] = 1; // Start with one cell in the middle
    return {
      grid: initialGrid,
      time: 0,
      x: 0,
      phase: 'highlight', // 'highlight' or 'apply'
      highlightedRule: -1 // This is the display index (0-7 for patterns 111-000)
    };
  };

  const [anim, setAnim] = useState(createInitialAnimState());

  useEffect(() => {
    setAnim(createInitialAnimState()); // Reset animation when rule or model changes

    if (model !== ModelType.ECA) {
      const p = 0.6;
      const staticGrid = new Uint8Array(W * T);
      for(let i=0; i<staticGrid.length; i++) {
        staticGrid[i] = Math.random() < p ? 1 : 0;
      }
      setAnim(prev => ({ ...prev, grid: staticGrid }));
      return;
    }

    const timer = setInterval(() => {
      setAnim(prevAnim => {
        const { grid, time, x, phase, highlightedRule } = prevAnim;
        
        if (time >= T - 1) { // End of animation, reset
          setTimeout(() => setAnim(createInitialAnimState()), 800);
          return { ...prevAnim, time: T }; // Freeze animation
        }

        if (phase === 'highlight') {
          const left = grid[time * W + (x - 1 + W) % W];
          const center = grid[time * W + x];
          const right = grid[time * W + (x + 1) % W];
          const patternValue = (left << 2) | (center << 1) | right;
          const displayIndex = 7 - patternValue;
          
          return { ...prevAnim, phase: 'apply', highlightedRule: displayIndex };
        
        } else { // phase === 'apply'
          // FIX: The `highlightedRule` is the visualizer's display index (0..7).
          // To get the correct rule bit, we must convert it back to the pattern's actual value (7..0).
          const patternValue = 7 - highlightedRule;
          const result = (rule >> patternValue) & 1;
          
          const newGrid = new Uint8Array(grid);
          newGrid[(time + 1) * W + x] = result;

          let nextX = x + 1;
          let nextTime = time;
          if (nextX >= W) {
            nextX = 0;
            nextTime++;
          }
          
          return {
            grid: newGrid,
            time: nextTime,
            x: nextX,
            phase: 'highlight',
            highlightedRule: -1
          };
        }
      });
    }, 600); // Slower animation speed (600ms per phase)

    return () => clearInterval(timer);
  }, [model, rule]);
  
  const { grid, time, x, phase, highlightedRule } = anim;

  const renderEcaAnimation = () => (
    <div>
        <p className="text-sm text-gray-400 mb-4">
            For each cell in a new row, we look at the 3-cell neighborhood above it. This pattern matches one of the 8 rules, which determines the new cell's state (active or inactive).
        </p>
        <EcaRuleVisualizer rule={rule} highlight={highlightedRule} />
        <div className="mt-4 p-2 bg-black rounded-md flex flex-col gap-px items-center">
            {Array.from({length: T}).map((_, t) => (
                <div key={t} className="flex gap-px relative">
                    { phase === 'apply' && t === time && (
                      <div className="absolute h-4 border-2 border-teal-400 rounded transition-all duration-300"
                           style={{width: '30px', left: `${(x-1)*10}px`}}></div>
                    )}
                     { phase === 'apply' && t === time + 1 && (
                      <div className="absolute w-2 h-2 bg-teal-400/50 rounded-sm transition-all duration-300 animate-pulse"
                           style={{left: `${x*10}px`}}></div>
                    )}
                    {Array.from({length: W}).map((_, i) => (
                        <div key={i} className={`w-2 h-2 rounded-sm ${grid[t * W + i] ? 'bg-white' : 'bg-gray-700'}`}></div>
                    ))}
                </div>
            ))}
        </div>
    </div>
  );
  
  const renderPercolationAnimation = () => (
      <div>
        <p className="text-sm text-gray-400 mb-4">
          In percolation models, the grid of active (white) and inactive (black) sites is generated based on a probability `p`.
          The algorithm then scans this static grid to find clusters, which are groups of connected active sites.
          Below, different colors highlight the distinct clusters found.
        </p>
         <div className="mt-4 p-2 bg-black rounded-md flex flex-col gap-px items-center">
             <p className="text-gray-500 text-xs">(Animation coming soon for this model)</p>
         </div>
      </div>
  );

  const formatModelName = (m: ModelType) => {
    switch (m) {
      case ModelType.ECA: return 'Elementary Cellular Automata';
      case ModelType.ISOTROPIC_SITE: return 'Isotropic Percolation (Site)';
      case ModelType.ISOTROPIC_BOND: return 'Isotropic Percolation (Bond)';
      case ModelType.DP_BOND: return 'Directed Percolation (Bond)';
      case ModelType.DP_SITE: return 'Directed Percolation (Site)';
      default: return m;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-gray-800 rounded-lg p-6 w-full max-w-lg border border-gray-600 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xl font-bold text-teal-400">How It Works: {formatModelName(model)}</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-white">&times;</button>
        </div>
        {model === ModelType.ECA ? renderEcaAnimation() : renderPercolationAnimation()}
      </div>
    </div>
  );
}


// --- Main Control Panel Component ---
interface ControlPanelProps {
  model: ModelType;
  setModel: (val: ModelType) => void;
  width: number;
  setWidth: (val: number) => void;
  steps: number;
  setSteps: (val: number) => void;
  rule: number;
  setRule: (val: number) => void;
  density: number;
  setDensity: (val: number) => void;
  probability: number;
  setProbability: (val: number) => void;
  palette: PaletteType;
  setPalette: (val: PaletteType) => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  model, setModel,
  width, setWidth,
  steps, setSteps,
  rule, setRule,
  density, setDensity,
  probability, setProbability,
  palette, setPalette
}) => {
  const [showHelp, setShowHelp] = useState(false);
  
  const getTip = () => {
    switch (model) {
      case ModelType.ECA: return "Rule 110, 18, 54 show complex percolation.";
      case ModelType.ISOTROPIC_SITE: return "Critical site probability p_c ≈ 0.5927 for 2D square lattice.";
      case ModelType.ISOTROPIC_BOND: return "Critical bond probability p_c = 0.5 for 2D square lattice.";
      case ModelType.DP_BOND: return "Directed Bond Percolation p_c ≈ 0.6447.";
      case ModelType.DP_SITE: return "Directed Site Percolation p_c ≈ 0.7055.";
      default: return "";
    }
  };

  return (
    <>
      {showHelp && <HowItWorksModal model={model} rule={rule} onClose={() => setShowHelp(false)} />}
      <div className="flex flex-col gap-6 p-4 bg-gray-800 rounded-lg shadow-lg border border-gray-700 h-full overflow-y-auto">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-bold text-teal-400">Configuration</h2>
          <button 
            onClick={() => setShowHelp(true)}
            className="text-xs bg-teal-800/50 hover:bg-teal-700/50 text-teal-300 px-3 py-1 rounded-md transition-colors border border-teal-700"
          >
            How It Works
          </button>
        </div>

        {/* Model Selection */}
        <div className="space-y-2">
          <label className="text-sm font-medium text-gray-300">Model</label>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value as ModelType)}
            className="w-full bg-gray-700 text-white border border-gray-600 rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value={ModelType.ECA}>Elementary Cellular Automata</option>
            <option value={ModelType.ISOTROPIC_SITE}>Isotropic Percolation (Site)</option>
            <option value={ModelType.ISOTROPIC_BOND}>Isotropic Percolation (Bond)</option>
            <option value={ModelType.DP_BOND}>Directed Percolation (Bond)</option>
            <option value={ModelType.DP_SITE}>Directed Percolation (Site)</option>
          </select>
        </div>

        {/* Rule Selection (ECA Only) */}
        {model === ModelType.ECA && (
          <>
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-300">Rule (0-255)</label>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0"
                  max="255"
                  value={rule}
                  onChange={(e) => setRule(Number(e.target.value))}
                  className="w-full accent-teal-500 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer"
                />
                <input
                  type="number"
                  min="0"
                  max="255"
                  value={rule}
                  onChange={(e) => setRule(Math.max(0, Math.min(255, Number(e.target.value))))}
                  className="w-16 bg-gray-700 text-white border border-gray-600 rounded px-2 py-1 text-center"
                />
              </div>
            </div>
            <EcaRuleVisualizer rule={rule} />
          </>
        )}

        {/* Probability p (Isotropic/DP) */}
        {model !== ModelType.ECA && (
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-300">
              {model.includes('ISOTROPIC') ? 'Occupation Prob (p)' : 'Trans. Probability (p)'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="0.000"
                max="1.000"
                step="0.001"
                value={probability}
                onChange={(e) => setProbability(Number(e.target.value))}
                className="w-full accent-teal-500 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer"
              />
              <span className="w-16 text-right text-gray-400 font-mono">{probability.toFixed(3)}</span>
            </div>
          </div>
        )}

        {/* System Size L */}
        <div className="space-y-2">
          <label className="text-sm font-medium text-gray-300">System Size (L)</label>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min="50"
              max="5000"
              step="50"
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
              className="w-full accent-blue-500 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer"
            />
            <span className="w-16 text-right text-gray-400 font-mono">{width}</span>
          </div>
        </div>

        {/* Horizon Time T */}
        <div className="space-y-2">
          <label className="text-sm font-medium text-gray-300">Horizon Time (T)</label>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min="50"
              max="5000"
              step="50"
              value={steps}
              onChange={(e) => setSteps(Number(e.target.value))}
              className="w-full accent-purple-500 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer"
            />
            <span className="w-16 text-right text-gray-400 font-mono">{steps}</span>
          </div>
        </div>

        {/* Initial Density (ECA/DP) - Hide for Isotropic as it uses p for whole grid */}
        {model !== ModelType.ISOTROPIC_SITE && model !== ModelType.ISOTROPIC_BOND && (
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-300">Initial Density (t=0)</label>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="0.01"
                max="0.99"
                step="0.01"
                value={density}
                onChange={(e) => setDensity(Number(e.target.value))}
                className="w-full accent-green-500 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer"
              />
              <span className="w-16 text-right text-gray-400 font-mono">{density.toFixed(2)}</span>
            </div>
          </div>
        )}

        {/* Palette Selection */}
        <div className="space-y-2">
          <label className="text-sm font-medium text-gray-300">Color Palette</label>
          <select
            value={palette}
            onChange={(e) => setPalette(e.target.value as PaletteType)}
            className="w-full bg-gray-700 text-white border border-gray-600 rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value={PaletteType.RANDOM}>Random Hues</option>
            <option value={PaletteType.HEATMAP}>Heatmap (Size)</option>
            <option value={PaletteType.MODULO}>Modulo Stripes</option>
            <option value={PaletteType.MONOCHROME}>Monochrome</option>
          </select>
        </div>

        <div className="mt-auto p-4 bg-gray-900 rounded bg-opacity-50 text-xs text-gray-400">
          <p className="font-semibold text-teal-500 mb-1">Info:</p>
          <p>{getTip()}</p>
        </div>
      </div>
    </>
  );
};
