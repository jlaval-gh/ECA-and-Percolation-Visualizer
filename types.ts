export interface SimulationParams {
  model: ModelType;
  rule: number;
  width: number; // L
  steps: number; // T
  density: number; // Initial density (for t=0)
  probability: number; // Percolation probability p (for Isotropic/DP)
  seed: number;
}

export enum ModelType {
  ECA = 'ECA',
  ISOTROPIC_SITE = 'ISOTROPIC_SITE',
  ISOTROPIC_BOND = 'ISOTROPIC_BOND',
  DP_BOND = 'DP_BOND',
  DP_SITE = 'DP_SITE',
}

export interface ClusterData {
  id: number;
  size: number;
}

export interface SimulationResult {
  model: ModelType;
  grid: Uint8Array; // Flattened T * L
  labels: Int32Array; // Flattened T * L
  width: number;
  steps: number;
  clusterStats: ClusterStats;
}

export interface ClusterStats {
  distribution: { size: number; count: number; survival: number }[];
  tau: number;           // Best estimate (FSS / Bi-linear)
  tauSimple: number;     // Simple OLS estimate
  maxClusterSize: number;
  clusterCount: number;
  regression?: {         // Multivariate / Bi-linear (ln s, s)
    slope: number;       // Coefficient for ln(s)
    intercept: number;   // Constant
    cutoff: number;      // Coefficient for s
  };
  simpleRegression?: {   // Simple Linear (ln s)
    slope: number;
    intercept: number;
    rSquared: number;
  };
}

export enum PaletteType {
  RANDOM = 'RANDOM',
  HEATMAP = 'HEATMAP',
  MONOCHROME = 'MONOCHROME',
  MODULO = 'MODULO',
}