import React, { useState } from 'react';
import {
  ComposedChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Label
} from 'recharts';
import { ClusterStats } from '../types';

interface StatsPanelProps {
  stats: ClusterStats;
}

const StatsPanel: React.FC<StatsPanelProps> = ({ stats }) => {
  const [activeTab, setActiveTab] = useState<'fss' | 'ols'>('fss');

  // Manual Log-Log transformation
  // Filter size > 1 as requested
  const chartData = stats.distribution
    .filter(d => d.size > 1 && d.survival > 0)
    .map(d => ({
      logSize: Math.log10(d.size),
      logSurvival: Math.log10(d.survival),
      size: d.size,
      survival: d.survival
    }));

  // --- 1. Generate Bi-Linear / FSS Curve Points ---
  // Model: ln(P) = intercept + slope * ln(s) + cutoff * s
  let fitLineData: { logSize: number; logSurvival: number }[] = [];
  
  if (stats.regression && chartData.length > 1) {
    const minLogSize = Math.min(...chartData.map(d => d.logSize));
    const maxLogSize = Math.max(...chartData.map(d => d.logSize));
    
    // Generate ~50 points for a smooth curve
    const steps = 50;
    const stepSize = (maxLogSize - minLogSize) / (steps - 1);
    const ln10 = Math.LN10;

    fitLineData = Array.from({ length: steps }, (_, i) => {
        const logS = minLogSize + i * stepSize; // log10(s)
        const s = Math.pow(10, logS);
        
        const lnP = stats.regression!.intercept + 
                    stats.regression!.slope * (logS * ln10) + 
                    stats.regression!.cutoff * s;
        
        const logP = lnP / ln10;
        return { logSize: logS, logSurvival: logP };
    });
  }

  // --- 2. Generate Simple Linear Regression Line ---
  // Model: ln(P) = intercept + slope * ln(s)
  let simpleFitData: { logSize: number; logSurvival: number }[] = [];
  if (stats.simpleRegression && chartData.length > 1) {
    const minLogSize = Math.min(...chartData.map(d => d.logSize));
    const maxLogSize = Math.max(...chartData.map(d => d.logSize));
    
    simpleFitData = [
      {
        logSize: minLogSize,
        logSurvival: (stats.simpleRegression.intercept + stats.simpleRegression.slope * (minLogSize * Math.LN10)) / Math.LN10
      },
      {
        logSize: maxLogSize,
        logSurvival: (stats.simpleRegression.intercept + stats.simpleRegression.slope * (maxLogSize * Math.LN10)) / Math.LN10
      }
    ];
  }

  return (
    <div className="flex flex-col h-full bg-gray-800 rounded-lg shadow-lg border border-gray-700 p-4">
      <h2 className="text-xl font-bold text-teal-400 mb-4 flex justify-between items-center">
        <span>Statistics</span>
        <span className="text-sm font-mono text-gray-400">
          N<sub>clusters</sub>: {stats.clusterCount}
        </span>
      </h2>

      {/* Tabs */}
      <div className="flex border-b border-gray-700 mb-4">
        <button
          className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider transition-colors focus:outline-none ${
            activeTab === 'fss'
              ? 'text-teal-400 border-b-2 border-teal-400'
              : 'text-gray-500 hover:text-gray-300 border-b-2 border-transparent'
          }`}
          onClick={() => setActiveTab('fss')}
        >
          Finite-Size Scaling
        </button>
        <button
          className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider transition-colors focus:outline-none ${
            activeTab === 'ols'
              ? 'text-teal-400 border-b-2 border-teal-400'
              : 'text-gray-500 hover:text-gray-300 border-b-2 border-transparent'
          }`}
          onClick={() => setActiveTab('ols')}
        >
          Simple Power Law
        </button>
      </div>

      {/* Tab Content: Summary Box */}
      <div className="mb-4 flex-none">
        {activeTab === 'fss' && (
          <div className="bg-gray-700/50 p-3 rounded-lg border border-gray-600">
            <div className="flex justify-between items-baseline">
              <div className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">
                Bi-linear Model (FSS)
              </div>
              <div className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">
                Est. Fisher Exponent
              </div>
            </div>
            <div className="flex justify-between items-end mt-1">
               <div className="text-xs text-gray-400">
                 Corrects for finite-size cutoff
               </div>
               <div className="text-3xl font-bold text-teal-300">
                  τ ≈ {stats.tau.toFixed(3)}
               </div>
            </div>
          </div>
        )}

        {activeTab === 'ols' && (
          <div className="bg-gray-700/50 p-3 rounded-lg border border-gray-600">
             <div className="flex justify-between items-baseline">
              <div className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">
                Simple Linear Regression
              </div>
              <div className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">
                Est. Fisher Exponent
              </div>
            </div>
            <div className="flex justify-between items-end mt-1">
               <div className="text-xs text-gray-400 font-mono">
                 R² = {stats.simpleRegression?.rSquared.toFixed(4)}
               </div>
               <div className="text-3xl font-bold text-gray-200">
                  τ ≈ {stats.tauSimple.toFixed(3)}
               </div>
            </div>
          </div>
        )}
      </div>

      {/* Chart */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col items-center">
        <p className="text-xs text-gray-500 mb-2 w-full text-left px-2">
          {activeTab === 'fss' ? 'Log-Log Survival with Bi-linear Fit' : 'Log-Log Survival with Linear Fit'}
        </p>
        
        <div className="w-full max-w-[320px] aspect-square relative bg-gray-900/50 rounded border border-gray-700">
          {chartData.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart margin={{ top: 20, right: 20, bottom: 20, left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                <XAxis 
                  type="number" 
                  dataKey="logSize" 
                  name="Log Size" 
                  domain={['auto', 'auto']}
                  stroke="#9ca3af"
                  tick={{fill: '#9ca3af', fontSize: 10}}
                  tickFormatter={(val) => `10^${Math.round(val * 10)/10}`}
                  allowDataOverflow={false}
                >
                  <Label value="log₁₀(s)" offset={0} position="insideBottom" fill="#6b7280" fontSize={12} dy={10} />
                </XAxis>
                <YAxis 
                  type="number" 
                  dataKey="logSurvival" 
                  name="Log Survival" 
                  domain={['auto', 'auto']}
                  stroke="#9ca3af"
                  tick={{fill: '#9ca3af', fontSize: 10}}
                  tickFormatter={(val) => `10^${Math.round(val * 10)/10}`}
                  allowDataOverflow={false}
                >
                   <Label value="log₁₀ P(S ≥ s)" angle={-90} position="insideLeft" fill="#6b7280" fontSize={12} />
                </YAxis>
                <Tooltip 
                  cursor={{ strokeDasharray: '3 3' }}
                  contentStyle={{ backgroundColor: '#1f2937', borderColor: '#4b5563', color: '#f3f4f6' }}
                  formatter={(value: number, name: string, props: any) => {
                     if (name === "Log Size") return [props.payload.size, "Size"];
                     if (name === "Log Survival") return [props.payload.survival?.toExponential(2), "Survival"];
                     return [value, name];
                  }}
                  labelFormatter={() => ''}
                />
                
                {/* Common Data Points */}
                <Scatter name="Survival" data={chartData} fill="#2dd4bf" shape="circle" r={2} isAnimationActive={false} />
                
                {/* Conditionally Render Fit Lines */}
                {activeTab === 'ols' && (
                  <Scatter 
                      name="Simple Fit" 
                      data={simpleFitData} 
                      line={{ stroke: '#9ca3af', strokeWidth: 2, strokeDasharray: '4 4' }} 
                      shape={() => null} 
                      isAnimationActive={false} 
                      legendType="none"
                  />
                )}

                {activeTab === 'fss' && (
                  <Scatter 
                      name="Bi-linear Fit" 
                      data={fitLineData} 
                      line={{ stroke: '#f87171', strokeWidth: 2 }} 
                      shape={() => null} 
                      isAnimationActive={false} 
                      legendType="none"
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
             <div className="w-full h-full flex items-center justify-center text-gray-500 text-sm">
               Not enough data
             </div>
          )}
        </div>
      </div>

      {/* Regression Details Table */}
      <div className="mt-4 p-3 bg-gray-900/50 rounded text-xs font-mono border border-gray-700 min-h-[110px]">
        {activeTab === 'fss' && stats.regression ? (
          <>
            <div className="mb-2 text-teal-400 font-bold border-b border-gray-700 pb-1 flex justify-between">
              <span>Finite-Size Scaling Parameters</span>
            </div>
            <div className="mb-2 text-gray-400 italic text-[10px]">
              ln P ≈ A - (τ-1)ln s - s/s<sub>cut</sub>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-gray-400">
              <span>A (Intercept):</span>
              <span className="text-right text-gray-200">{stats.regression.intercept.toFixed(3)}</span>
              
              <span>Slope (1-τ):</span>
              <span className="text-right text-gray-200">{stats.regression.slope.toFixed(3)}</span>
              
              <span>Cutoff Coeff:</span>
              <span className="text-right text-gray-200">{stats.regression.cutoff.toExponential(3)}</span>
              
              <span>s<sub>cut</sub>:</span>
              <span className="text-right text-teal-300">
                {stats.regression.cutoff !== 0 ? Math.abs(1 / stats.regression.cutoff).toFixed(1) : '∞'}
              </span>
            </div>
          </>
        ) : activeTab === 'ols' && stats.simpleRegression ? (
          <>
            <div className="mb-2 text-gray-300 font-bold border-b border-gray-700 pb-1 flex justify-between">
              <span>Simple Regression Parameters</span>
            </div>
            <div className="mb-2 text-gray-400 italic text-[10px]">
              ln P ≈ A - (τ-1)ln s
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-gray-400">
              <span>A (Intercept):</span>
              <span className="text-right text-gray-200">{stats.simpleRegression.intercept.toFixed(3)}</span>
              
              <span>Slope (1-τ):</span>
              <span className="text-right text-gray-200">{stats.simpleRegression.slope.toFixed(3)}</span>
              
              <span>Correlation (R²):</span>
              <span className="text-right text-teal-300">{stats.simpleRegression.rSquared.toFixed(4)}</span>
            </div>
          </>
        ) : (
          <div className="text-center text-gray-500 pt-4">No regression data available</div>
        )}
      </div>
    </div>
  );
};

export default StatsPanel;