import React, { useEffect, useRef, useState, useCallback } from 'react';
import { PaletteType, SimulationResult, ModelType } from '../types';

interface VisualizerProps {
  data: SimulationResult;
  palette: PaletteType;
}

const Visualizer: React.FC<VisualizerProps> = ({ data, palette }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Zoom and Pan State
  const [transform, setTransform] = useState({ x: 0, y: 0, k: 1 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // Function to fit content to container
  const fitToScreen = useCallback(() => {
    if (containerRef.current) {
      const { width: cw, height: ch } = containerRef.current.getBoundingClientRect();
      const { width: dw, steps: dh, model } = data;
      const isBondModel = model === ModelType.ISOTROPIC_BOND || model === ModelType.DP_BOND;
      const R = isBondModel ? 4 : 1;
      const drawWidth = dw * R;
      const drawHeight = dh * R;
      
      // Calculate scale to fit with some padding
      const padding = 20;
      const availableW = cw - padding * 2;
      const availableH = ch - padding * 2;
      
      let scale = Math.min(availableW / drawWidth, availableH / drawHeight);
      if (scale <= 0) scale = 1; // Fallback
      
      // Center the image
      const x = (cw - drawWidth * scale) / 2;
      const y = (ch - drawHeight * scale) / 2;

      setTransform({ x, y, k: scale });
    }
  }, [data.width, data.steps, data.model]);

  // Initial fit when dimensions change
  useEffect(() => {
    fitToScreen();
  }, [fitToScreen]);

  // Drawing Logic
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { model, width, steps, grid, labels, clusterStats } = data;
    
    const isBondModel = model === ModelType.ISOTROPIC_BOND || model === ModelType.DP_BOND;
    const R = isBondModel ? 4 : 1;
    const drawWidth = width * R;
    const drawHeight = steps * R;

    // Resize canvas internal resolution to match data
    canvas.width = drawWidth;
    canvas.height = drawHeight;

    // Create ImageData buffer
    const imageData = ctx.createImageData(drawWidth, drawHeight);
    const buf = imageData.data;
    
    // Fill with black
    buf.fill(0);
    for (let i = 3; i < buf.length; i += 4) {
      buf[i] = 255; // Alpha
    }

    // Pre-calculate colors
    const labelColorMap = new Map<number, [number, number, number]>();

    const getLabelColor = (label: number, size: number): [number, number, number] => {
      if (palette === PaletteType.MONOCHROME) return [255, 255, 255]; 

      if (labelColorMap.has(label)) return labelColorMap.get(label)!;

      let r = 0, g = 0, b = 0;

      if (palette === PaletteType.RANDOM) {
        const goldenAngle = 137.508;
        const hue = (label * goldenAngle) % 360;
        const s = 0.8, v = 0.95;
        const f = (n: number, k = (n + hue / 60) % 6) => v - v * s * Math.max(Math.min(k, 4 - k, 1), 0);
        r = f(5) * 255;
        g = f(3) * 255;
        b = f(1) * 255;
      } else if (palette === PaletteType.MODULO) {
        const mod = label % 3;
        if (mod === 0) [r, g, b] = [239, 68, 68]; 
        else if (mod === 1) [r, g, b] = [59, 130, 246]; 
        else [r, g, b] = [16, 185, 129]; 
      } else if (palette === PaletteType.HEATMAP) {
         const maxLog = Math.log(clusterStats.maxClusterSize || 1);
         const valLog = Math.log(size);
         const intensity = maxLog > 0 ? valLog / maxLog : 0;
         // Plasma-like heatmap
         r = 255 * intensity;
         g = 100 + 155 * intensity;
         b = 255 * (1 - intensity);
      }

      const color: [number, number, number] = [Math.floor(r), Math.floor(g), Math.floor(b)];
      labelColorMap.set(label, color);
      return color;
    };

    // Pre-calc sizes for coloring if needed
    const sizeMap = new Map<number, number>();
    if (palette === PaletteType.HEATMAP) {
      for(let i=0; i<labels.length; i++) {
        if(labels[i] > 0) sizeMap.set(labels[i], (sizeMap.get(labels[i]) || 0) + 1);
      }
    }

    const setPixel = (px: number, py: number, r: number, g: number, b: number) => {
      if (px < 0 || px >= drawWidth || py < 0 || py >= drawHeight) return;
      const idx = (py * drawWidth + px) * 4;
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
    };

    for (let t = 0; t < steps; t++) {
      for (let x = 0; x < width; x++) {
        const i = t * width + x;
        const val = grid[i];
        
        if (isBondModel) {
          if ((val & 1) === 0) continue; // Not active
          
          const label = labels[i];
          const size = palette === PaletteType.HEATMAP ? (sizeMap.get(label) || 1) : 0;
          const [r, g, b] = getLabelColor(label, size);
          
          // Node (3x3)
          for (let dy = 1; dy <= 3; dy++) {
            for (let dx = 1; dx <= 3; dx++) {
              setPixel(4 * x + dx, 4 * t + dy, r, g, b);
            }
          }
          
          if (model === ModelType.ISOTROPIC_BOND) {
            // Right bond (1x1)
            if (val & 2) {
              setPixel((4 * x + 4) % drawWidth, 4 * t + 2, r, g, b);
            }
            // Down bond (1x1)
            if (val & 4) {
              setPixel(4 * x + 2, 4 * t + 4, r, g, b);
            }
          } else if (model === ModelType.DP_BOND) {
            // Left parent bond (1x1)
            if (val & 2) {
              setPixel((4 * x) % drawWidth, 4 * t, r, g, b);
            }
            // Right parent bond (1x1)
            if (val & 4) {
              setPixel((4 * x + 4) % drawWidth, 4 * t, r, g, b);
            }
          }
        } else {
          if (val === 1) {
            const label = labels[i];
            const size = palette === PaletteType.HEATMAP ? (sizeMap.get(label) || 1) : 0;
            const [r, g, b] = getLabelColor(label, size);
            
            setPixel(x, t, r, g, b);
          }
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);

  }, [data, palette]);

  // Event Handlers
  const handleWheel = (e: React.WheelEvent) => {
    if (!containerRef.current) return;
    
    const rect = containerRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const zoomIntensity = 0.1;
    const delta = e.deltaY < 0 ? (1 + zoomIntensity) : (1 - zoomIntensity);
    
    const newK = Math.min(Math.max(0.1, transform.k * delta), 100);
    
    const worldX = (mouseX - transform.x) / transform.k;
    const worldY = (mouseY - transform.y) / transform.k;
    
    const newX = mouseX - worldX * newK;
    const newY = mouseY - worldY * newK;

    setTransform({ k: newK, x: newX, y: newY });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Only left click
    setIsDragging(true);
    setDragStart({ 
      x: e.clientX - transform.x, 
      y: e.clientY - transform.y 
    });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setTransform(prev => ({
      ...prev,
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    }));
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleZoomBtn = (factor: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;

    const newK = Math.min(Math.max(0.1, transform.k * factor), 100);
    
    const worldX = (cx - transform.x) / transform.k;
    const worldY = (cy - transform.y) / transform.k;
    const newX = cx - worldX * newK;
    const newY = cy - worldY * newK;
    
    setTransform({ k: newK, x: newX, y: newY });
  };

  return (
    <div 
      ref={containerRef}
      className={`w-full h-full bg-black rounded-lg border border-gray-700 overflow-hidden relative select-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      <div className="absolute top-3 left-3 z-10 group">
        <div className="bg-black/70 backdrop-blur-sm text-white px-4 py-2 rounded-lg border border-white/10 cursor-pointer">
            <div className="font-semibold text-teal-400">Space-Time Diagram</div>
            <div className="text-gray-300 mt-2 text-xs leading-snug max-h-0 opacity-0 group-hover:max-h-40 group-hover:opacity-100 transition-all duration-300 overflow-hidden w-64">
              This shows the system evolving over time (flowing downwards). Each colored region is a distinct cluster of connected active cells.
            </div>
        </div>
      </div>

      {/* Controls Overlay */}
      <div className="absolute bottom-4 right-4 z-10 flex flex-col gap-2">
        <div className="bg-gray-800 text-white text-xs px-2 py-1 rounded text-center border border-gray-600 font-mono mb-1">
          {Math.round(transform.k * 100)}%
        </div>
        <button 
          onClick={() => handleZoomBtn(1.2)} 
          className="bg-gray-800 hover:bg-gray-700 text-white p-2 rounded-full shadow-lg border border-gray-600 transition-colors"
          title="Zoom In"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
        </button>
        <button 
          onClick={() => handleZoomBtn(0.8)} 
          className="bg-gray-800 hover:bg-gray-700 text-white p-2 rounded-full shadow-lg border border-gray-600 transition-colors"
          title="Zoom Out"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
        </button>
        <button 
          onClick={fitToScreen} 
          className="bg-teal-600 hover:bg-teal-500 text-white p-2 rounded-full shadow-lg border border-teal-400 transition-colors mt-2"
          title="Fit to Screen"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path></svg>
        </button>
      </div>

      <canvas 
        ref={canvasRef} 
        className="shadow-2xl absolute top-0 left-0"
        style={{ 
          imageRendering: transform.k >= 1 ? 'pixelated' : 'auto', 
          transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.k})`,
          transformOrigin: '0 0',
          willChange: 'transform'
        }}
      />
    </div>
  );
};

export default Visualizer;