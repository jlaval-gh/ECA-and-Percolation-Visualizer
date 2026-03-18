import { ClusterStats, SimulationResult, ModelType } from '../types';

/**
 * Runs the simulation based on the selected model.
 */
export const runSimulation = (
  model: ModelType,
  rule: number,
  width: number,
  steps: number,
  density: number,
  probability: number
): Uint8Array => {
  const size = width * steps;
  const grid = new Uint8Array(size);
  
  // Model: Isotropic Percolation (Static 2D random field)
  // Treats (t,x) as just spatial (y,x) with site occupation probability p
  if (model === ModelType.ISOTROPIC_SITE) {
    for (let i = 0; i < size; i++) {
      grid[i] = Math.random() < probability ? 1 : 0;
    }
    return grid;
  }

  if (model === ModelType.ISOTROPIC_BOND) {
    for (let i = 0; i < size; i++) {
      let val = 1; // Node is always present
      if (Math.random() < probability) val |= 2; // Right bond
      if (Math.random() < probability) val |= 4; // Down bond
      grid[i] = val;
    }
    return grid;
  }

  // Initialize first row for Time-Evolving models (ECA, DP)
  // For DP, this is the initial active seed density
  for (let x = 0; x < width; x++) {
    grid[x] = Math.random() < density ? 1 : 0;
  }

  // Precompute rule table for ECA
  const ruleTable = new Uint8Array(8);
  if (model === ModelType.ECA) {
    for (let i = 0; i < 8; i++) {
      ruleTable[i] = (rule >> i) & 1;
    }
  }

  // Evolve
  for (let t = 1; t < steps; t++) {
    const rowOffset = t * width;
    const prevRowOffset = (t - 1) * width;
    
    for (let x = 0; x < width; x++) {
      // Periodic boundary conditions indices
      const leftIdx = prevRowOffset + ((x - 1 + width) % width);
      const centerIdx = prevRowOffset + x;
      const rightIdx = prevRowOffset + ((x + 1) % width);

      if (model === ModelType.ECA) {
        const left = grid[leftIdx];
        const center = grid[centerIdx];
        const right = grid[rightIdx];
        const pattern = (left << 2) | (center << 1) | right;
        grid[rowOffset + x] = ruleTable[pattern];

      } else if (model === ModelType.DP_BOND) {
        // Directed Bond Percolation (1+1D)
        // Active if connected to active parent via open bond.
        // Bonds open with probability 'probability'
        const leftActive = (grid[leftIdx] & 1) !== 0;
        const rightActive = (grid[rightIdx] & 1) !== 0;
        
        let val = 0;
        let isActive = false;
        if (leftActive && Math.random() < probability) {
            isActive = true;
            val |= 2; // Left parent bond
        }
        if (rightActive && Math.random() < probability) {
            isActive = true;
            val |= 4; // Right parent bond
        }
        
        if (isActive) val |= 1;
        grid[rowOffset + x] = val;

      } else if (model === ModelType.DP_SITE) {
        // Directed Site Percolation (1+1D)
        // Site (t,x) is open with probability 'probability'.
        // If open, it becomes active if at least one neighbor (left/right) is active.
        const leftActive = grid[leftIdx] === 1;
        const rightActive = grid[rightIdx] === 1;

        if ((leftActive || rightActive) && Math.random() < probability) {
            grid[rowOffset + x] = 1;
        } else {
            grid[rowOffset + x] = 0;
        }
      }
    }
  }

  return grid;
};

/**
 * Identify clusters using the Hoshen-Kopelman algorithm.
 * Adapted for 4-neighbor connectivity on the space-time lattice.
 * (Connecting t to t-1 and x to x-1/x+1)
 */
export const identifyClusters = (
  grid: Uint8Array,
  width: number,
  steps: number,
  model: ModelType
): { labels: Int32Array; stats: ClusterStats } => {
  const size = width * steps;
  const labels = new Int32Array(size).fill(0);
  const parent: number[] = [0]; // 0 is reserved for background
  let nextLabel = 1;

  const find = (i: number): number => {
    let root = i;
    while (root !== parent[root]) {
      root = parent[root];
    }
    // Path compression
    let curr = i;
    while (curr !== root) {
      const next = parent[curr];
      parent[curr] = root;
      curr = next;
    }
    return root;
  };

  const union = (i: number, j: number) => {
    const rootI = find(i);
    const rootJ = find(j);
    if (rootI !== rootJ) {
      // Union by index
      if (rootI < rootJ) parent[rootJ] = rootI;
      else parent[rootI] = rootJ;
    }
  };

  // First pass: assign labels based on neighbors
  for (let t = 0; t < steps; t++) {
    for (let x = 0; x < width; x++) {
      const idx = t * width + x;
      
      if (model === ModelType.ISOTROPIC_BOND || model === ModelType.DP_BOND) {
        if ((grid[idx] & 1) === 0) continue;
      } else {
        if (grid[idx] === 0) continue;
      }

      const neighbors: number[] = [];

      if (model === ModelType.ISOTROPIC_BOND) {
        // Check Top (t-1, x)
        if (t > 0) {
          const topIdx = (t - 1) * width + x;
          if ((grid[topIdx] & 4) !== 0) neighbors.push(labels[topIdx]);
        }
        // Check Left (t, x-1)
        const leftX = (x - 1 + width) % width;
        const leftIdx = t * width + leftX;
        if ((grid[leftIdx] & 2) !== 0) neighbors.push(labels[leftIdx]);
      } else if (model === ModelType.DP_BOND) {
        // Check left parent
        if ((grid[idx] & 2) !== 0) {
           const leftIdx = (t - 1) * width + ((x - 1 + width) % width);
           neighbors.push(labels[leftIdx]);
        }
        // Check right parent
        if ((grid[idx] & 4) !== 0) {
           const rightIdx = (t - 1) * width + ((x + 1) % width);
           neighbors.push(labels[rightIdx]);
        }
      } else {
        // Check Top (t-1, x)
        if (t > 0) {
          const topIdx = (t - 1) * width + x;
          if (grid[topIdx] === 1) neighbors.push(labels[topIdx]);
        }

        // Check Left (t, x-1) - Periodic handling logic
        if (x > 0) {
          const leftIdx = t * width + (x - 1);
          if (grid[leftIdx] === 1) neighbors.push(labels[leftIdx]);
        }
      }

      // Filter valid labels
      const validNeighbors = neighbors.filter(l => l > 0);

      if (validNeighbors.length === 0) {
        // New cluster
        labels[idx] = nextLabel;
        parent[nextLabel] = nextLabel;
        nextLabel++;
      } else {
        // Assign to first neighbor's root
        const root = find(validNeighbors[0]);
        labels[idx] = root;
        // Union others
        for (let k = 1; k < validNeighbors.length; k++) {
          union(root, validNeighbors[k]);
        }
      }
    }
    
    // Handle Periodic X-boundary: Union (t, 0) and (t, width-1) if both active
    if (model !== ModelType.ISOTROPIC_BOND && model !== ModelType.DP_BOND) {
      const startIdx = t * width;
      const endIdx = t * width + width - 1;
      if (grid[startIdx] === 1 && grid[endIdx] === 1) {
          union(labels[startIdx], labels[endIdx]);
      }
    }
  }

  // Second pass: Relabel to canonical roots and count sizes
  const clusterSizes = new Map<number, number>();
  
  for (let i = 0; i < size; i++) {
    const isActive = (model === ModelType.ISOTROPIC_BOND || model === ModelType.DP_BOND) 
      ? (grid[i] & 1) !== 0 
      : grid[i] !== 0;

    if (isActive) {
      const root = find(labels[i]);
      labels[i] = root;
      clusterSizes.set(root, (clusterSizes.get(root) || 0) + 1);
    }
  }

  // Calculate Statistics
  const sizes = Array.from(clusterSizes.values());
  
  let maxClusterSize = 0;
  for (const s of sizes) {
    if (s > maxClusterSize) maxClusterSize = s;
  }
  
  // Distribution
  const sizeCounts = new Map<number, number>();
  sizes.forEach(s => sizeCounts.set(s, (sizeCounts.get(s) || 0) + 1));
  
  // Convert to array for sorting
  const distinctSizes = Array.from(sizeCounts.keys()).sort((a, b) => a - b);
  
  // Calculate Survival Function (CCDF)
  let totalClusters = sizes.length;
  let cumulative = totalClusters;
  
  const distribution = distinctSizes.map(size => {
    const count = sizeCounts.get(size) || 0;
    const survivalProb = cumulative / totalClusters;
    cumulative -= count; 
    return {
      size,
      count,
      survival: survivalProb
    };
  });

  // --- Regression Analysis ---

  let tau = 0;
  let tauSimple = 0;
  let regression = undefined;
  let simpleRegression = undefined;

  if (distribution.length > 3) {
    // Filter out size 1 as requested, and ensure valid log values
    const fitData = distribution.filter(d => d.size > 1 && d.survival > 0);
    
    if (fitData.length > 2) {
      const n = fitData.length;
      let sumY = 0;
      let sumX1 = 0; // ln(s)
      let sumX2 = 0; // s
      let sumX1Sq = 0;
      let sumX2Sq = 0;
      let sumX1X2 = 0;
      let sumX1Y = 0;
      let sumX2Y = 0;

      for(const d of fitData) {
        const x1 = Math.log(d.size); // Natural log for the regression math
        const x2 = d.size;
        const y = Math.log(d.survival);
        
        sumY += y;
        sumX1 += x1;
        sumX2 += x2;
        sumX1Sq += x1 * x1;
        sumX2Sq += x2 * x2;
        sumX1X2 += x1 * x2;
        sumX1Y += x1 * y;
        sumX2Y += x2 * y;
      }

      // --- 1. Simple Linear Regression (OLS) ---
      // ln(P) = A + B * ln(s)
      // Standard formulas
      const denomSimple = n * sumX1Sq - sumX1 * sumX1;
      if (denomSimple !== 0) {
        const slope = (n * sumX1Y - sumX1 * sumY) / denomSimple;
        const intercept = (sumY - slope * sumX1) / n;
        
        tauSimple = 1 - slope; // slope = -(tau-1) => tau = 1 - slope

        // Calculate R^2
        let ssTot = 0;
        let ssRes = 0;
        const meanY = sumY / n;
        for (const d of fitData) {
           const y = Math.log(d.survival);
           const x = Math.log(d.size);
           const pred = intercept + slope * x;
           ssTot += (y - meanY) * (y - meanY);
           ssRes += (y - pred) * (y - pred);
        }
        const rSquared = 1 - (ssRes / ssTot);
        
        simpleRegression = { slope, intercept, rSquared };
      }

      // --- 2. Multivariate / Bi-linear Regression (FSS Ansatz) ---
      // ln(P) = b0 + b1*ln(s) + b2*s
      // Solved via 3x3 System (Cramer's Rule)

      const det = 
        n * (sumX1Sq * sumX2Sq - sumX1X2 * sumX1X2) -
        sumX1 * (sumX1 * sumX2Sq - sumX1X2 * sumX2) +
        sumX2 * (sumX1 * sumX1X2 - sumX1Sq * sumX2);

      if (Math.abs(det) > 1e-12) {
        // Cramer's Rule for b1 (slope for ln(s))
        const detB1 = 
          n * (sumX1Y * sumX2Sq - sumX1X2 * sumX2Y) -
          sumY * (sumX1 * sumX2Sq - sumX1X2 * sumX2) +
          sumX2 * (sumX1 * sumX2Y - sumX1Y * sumX2);
        
        // Cramer's Rule for b0 (intercept)
        const detB0 = 
          sumY * (sumX1Sq * sumX2Sq - sumX1X2 * sumX1X2) -
          sumX1 * (sumX1Y * sumX2Sq - sumX1X2 * sumX2Y) +
          sumX2 * (sumX1Y * sumX1X2 - sumX1Sq * sumX2Y);

        // Cramer's Rule for b2 (cutoff coeff)
        const detB2 = 
          n * (sumX1Sq * sumX2Y - sumX1Y * sumX1X2) -
          sumX1 * (sumX1 * sumX2Y - sumX1Y * sumX2) +
          sumY * (sumX1 * sumX1X2 - sumX1Sq * sumX2);

        const b0 = detB0 / det;
        const b1 = detB1 / det;
        const b2 = detB2 / det;

        tau = 1 - b1;
        regression = { 
          intercept: b0, 
          slope: b1, 
          cutoff: b2 
        };
      } else if (simpleRegression) {
        // Fallback to simple if matrix singular
        tau = tauSimple;
        regression = { 
          intercept: simpleRegression.intercept, 
          slope: simpleRegression.slope, 
          cutoff: 0 
        };
      }
    }
  }

  return {
    labels,
    stats: {
      distribution,
      tau,
      tauSimple,
      maxClusterSize,
      clusterCount: totalClusters,
      regression,
      simpleRegression
    }
  };
};

export const getSimulation = (params: { 
  model: ModelType;
  rule: number; 
  width: number; 
  steps: number; 
  density: number; 
  probability: number;
}): SimulationResult => {
  const grid = runSimulation(
    params.model, 
    params.rule, 
    params.width, 
    params.steps, 
    params.density, 
    params.probability
  );
  const { labels, stats } = identifyClusters(grid, params.width, params.steps, params.model);
  return {
    model: params.model,
    grid,
    labels,
    width: params.width,
    steps: params.steps,
    clusterStats: stats
  };
};