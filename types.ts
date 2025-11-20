import { SimulationNodeDatum, SimulationLinkDatum } from 'd3';

export type DFDLevel = 'context' | 'level-1';

export interface SystemInput {
  users: string[];
  systempurpose: string;
  keyfeatures: string;
  hostingenvironment: string;
  sensitivedata: string;
  thirdpartyservices: string[];
  accessmethods: string[];
  cybercontrols: string[];
}

export interface TrustBoundary {
  name: string;
  components: string[]; // List of node IDs inside this boundary
}

export interface DFDFeatures {
  external_entities: string[];
  processes: string[];
  data_stores: string[];
  data_flows: string[];
  deployment: string;
  piidata: string[];
  trust_boundaries: TrustBoundary[];
}

export interface ParsedResponse {
  dfd_features: DFDFeatures;
  drawio_xml: string;
}

export interface D3Node extends SimulationNodeDatum {
  id: string;
  group: 'entity' | 'process' | 'store';
  label: string;
  boundary?: string;
  // Explicitly add D3 simulation properties to fix missing property errors
  x?: number;
  y?: number;
  fx?: number | null;
  fy?: number | null;
}

export interface D3Link extends SimulationLinkDatum<D3Node> {
  source: string | D3Node;
  target: string | D3Node;
  label?: string;
}