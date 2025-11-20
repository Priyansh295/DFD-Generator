import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { DFDFeatures, D3Node, D3Link } from '../types';

interface DFDGraphProps {
  data: DFDFeatures;
}

const DFDGraph: React.FC<DFDGraphProps> = ({ data }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });

  // Handle Resize
  useEffect(() => {
    if (!containerRef.current) return;
    const resizeObserver = new ResizeObserver((entries) => {
      if (entries[0]) {
        setDimensions({
          width: entries[0].contentRect.width,
          height: entries[0].contentRect.height,
        });
      }
    });
    resizeObserver.observe(containerRef.current);
    return () => resizeObserver.disconnect();
  }, []);

  // Main Graph Logic
  useEffect(() => {
    if (!svgRef.current || !data) return;

    const { width, height } = dimensions;
    let isHovering = false; 
    let hoveredNodeId: string | null = null;

    // --- 1. Data Prep & Normalization ---
    const normalize = (s: string) => s.trim().toLowerCase();
    const nodeMap = new Map<string, D3Node>();

    // LANE CONFIGURATION
    const LANE_OFFSET = width * 0.15; 
    const ENTITY_X = LANE_OFFSET;
    const PROCESS_X = width / 2;
    const STORE_X = width - LANE_OFFSET;

    const createNode = (rawId: string, group: D3Node['group']): D3Node => {
      const id = normalize(rawId);
      let boundary = 'Unknown';
      
      if (data.trust_boundaries) {
        const found = data.trust_boundaries.find(b => 
          b.components.some(c => normalize(c) === id || id.includes(normalize(c)))
        );
        if (found) boundary = found.name;
      }

      let initialX = PROCESS_X;
      if (group === 'entity') initialX = ENTITY_X;
      if (group === 'store') initialX = STORE_X;

      return { 
        id, 
        group, 
        label: rawId, 
        boundary, 
        x: initialX + (Math.random() - 0.5) * 20, 
        y: height / 2 + (Math.random() - 0.5) * (height * 0.6) 
      };
    };

    data.external_entities.forEach(id => nodeMap.set(normalize(id), createNode(id, 'entity')));
    data.processes.forEach(id => nodeMap.set(normalize(id), createNode(id, 'process')));
    data.data_stores.forEach(id => nodeMap.set(normalize(id), createNode(id, 'store')));

    const findNodeId = (rawName: string): string | null => {
      const clean = normalize(rawName);
      if (nodeMap.has(clean)) return clean;
      for (const existingId of nodeMap.keys()) {
        if (existingId === clean.slice(0, -1) || clean === existingId.slice(0, -1)) return existingId;
        if (existingId.includes(clean) || clean.includes(existingId)) {
             if (Math.abs(existingId.length - clean.length) < 3) return existingId;
        }
      }
      return null;
    };

    // --- 2. Link Creation ---
    const links: D3Link[] = [];
    
    data.data_flows.forEach((flowStr) => {
      const cleaned = flowStr.replace(/^\d+[\.\)]\s*/, '');
      const arrowParts = cleaned.split(/\s*->\s*|\s*→\s*/);
      if (arrowParts.length < 2) return;

      const sourceName = arrowParts[0].trim();
      const targetAndLabel = arrowParts[1].trim();
      
      let targetName = targetAndLabel;
      let flowLabel = "";

      if (targetAndLabel.includes(':')) {
          const parts = targetAndLabel.split(':');
          targetName = parts[0].trim();
          flowLabel = parts.slice(1).join(':').trim();
      }

      let sourceId = findNodeId(sourceName);
      let targetId = findNodeId(targetName);

      if (!sourceId) {
        sourceId = normalize(sourceName);
        nodeMap.set(sourceId, createNode(sourceName, 'process'));
      }
      if (!targetId) {
        targetId = normalize(targetName);
        nodeMap.set(targetId, createNode(targetName, 'process'));
      }
      
      if (sourceId && targetId && sourceId !== targetId) {
            links.push({ 
                source: sourceId, 
                target: targetId,
                label: flowLabel
            });
      }
    });

    const nodes = Array.from(nodeMap.values());

    // --- 3. D3 Setup ---
    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove(); 

    const defs = svg.append("defs");
    
    // Grid Pattern
    const pattern = defs.append("pattern")
      .attr("id", "grid")
      .attr("width", 40)
      .attr("height", 40)
      .attr("patternUnits", "userSpaceOnUse");
    pattern.append("path")
      .attr("d", "M 40 0 L 0 0 0 40")
      .attr("fill", "none")
      .attr("stroke", "#1e293b")
      .attr("stroke-width", 1);

    svg.append("rect")
      .attr("width", "100%")
      .attr("height", "100%")
      .attr("fill", "url(#grid)")
      .attr("opacity", 0.5);

    // Arrowhead Marker
    defs.append("marker")
      .attr("id", "arrowhead")
      .attr("viewBox", "0 -5 10 10")
      .attr("refX", 10) 
      .attr("refY", 0)
      .attr("markerWidth", 7)
      .attr("markerHeight", 7)
      .attr("orient", "auto")
      .append("path")
      .attr("d", "M0,-5L10,0L0,5")
      .attr("fill", "#94a3b8"); 

    // Glow Filter
    const glowFilter = defs.append("filter")
        .attr("id", "glow");
    glowFilter.append("feGaussianBlur")
        .attr("stdDeviation", "4")
        .attr("result", "coloredBlur");
    const feMerge = glowFilter.append("feMerge");
    feMerge.append("feMergeNode").attr("in", "coloredBlur");
    feMerge.append("feMergeNode").attr("in", "SourceGraphic");

    const contentGroup = svg.append("g");

    const zoom = d3.zoom()
        .scaleExtent([0.1, 4])
        .on("zoom", (event) => {
            contentGroup.attr("transform", event.transform);
        });
    svg.call(zoom as any);

    // --- STRUCTURED FORCE SIMULATION ---
    const simulation = d3.forceSimulation(nodes)
      .force("link", d3.forceLink(links).id((d: any) => d.id).distance(180).strength(0.5))
      .force("charge", d3.forceManyBody().strength(-800))
      .force("collide", d3.forceCollide(80).strength(1))
      .force("x", d3.forceX((d: any) => {
          if (d.group === 'entity') return ENTITY_X;
          if (d.group === 'store') return STORE_X;
          return PROCESS_X;
      }).strength(0.8))
      .force("y", d3.forceY(height / 2).strength(0.1));

    const boundaryGroup = contentGroup.append("g").attr("class", "boundaries");
    const linkGroup = contentGroup.append("g").attr("class", "links");
    const nodeGroup = contentGroup.append("g").attr("class", "nodes");
    const labelGroup = contentGroup.append("g").attr("class", "link-labels");

    const link = linkGroup
      .selectAll("line")
      .data(links)
      .join("line")
      .attr("stroke", "#475569")
      .attr("stroke-width", 1.5)
      .attr("stroke-opacity", 0.6)
      .attr("marker-end", "url(#arrowhead)")
      .style("transition", "stroke-width 0.2s, stroke 0.2s, opacity 0.2s");

    const linkLabels = labelGroup
        .selectAll("g")
        .data(links)
        .join("g")
        .attr("pointer-events", "none")
        .style("transition", "opacity 0.2s");

    linkLabels.append("rect")
        .attr("rx", 6)
        .attr("ry", 6)
        .attr("fill", "#0f172a")
        .attr("fill-opacity", 1)
        .attr("stroke", "#475569")
        .attr("stroke-width", 1)
        .style("filter", "drop-shadow(0 2px 3px rgba(0,0,0,0.5))");

    linkLabels.append("text")
        .attr("text-anchor", "middle")
        .attr("dy", "0.35em")
        .attr("fill", "#e2e8f0")
        .attr("font-size", "10px")
        .attr("font-family", "monospace")
        .attr("font-weight", "500")
        .text(d => d.label || "");

    // Node Drag & Hover Logic
    const node = nodeGroup
      .selectAll("g")
      .data(nodes)
      .join("g")
      .attr("cursor", "grab")
      .style("transition", "opacity 0.2s")
      .call(d3.drag<any, any>()
        .on("start", (event, d) => {
          if (!event.active) simulation.alphaTarget(0.3).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on("drag", (event, d) => {
          d.fx = event.x;
          d.fy = event.y;
        })
        .on("end", (event, d) => {
          if (!event.active) simulation.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        }));

    // Mouse Interactions
    node.on("mouseenter", function (event, d: any) {
      isHovering = true;
      hoveredNodeId = d.id;
      const hoveredId = d.id;

      // Find connected
      const connectedNodeIds = new Set<string>([hoveredId]);
      const connectedLinkIndices = new Set<number>();

      links.forEach((l: any, index) => {
        if (l.source.id === hoveredId || l.target.id === hoveredId) {
          connectedNodeIds.add(l.source.id);
          connectedNodeIds.add(l.target.id);
          connectedLinkIndices.add(index);
        }
      });

      // Dim all
      node.style("opacity", 0.1);
      link.style("opacity", 0.05);
      linkLabels.style("opacity", 0.05);

      // Highlight Connected
      node.filter((n: any) => connectedNodeIds.has(n.id))
        .style("opacity", 1);
      
      // Highlight Links
      link.filter((_, i) => connectedLinkIndices.has(i))
        .style("opacity", 1)
        .attr("stroke", "#818cf8")
        .attr("stroke-width", 2.5);

      // Highlight Labels
      linkLabels.filter((_, i) => connectedLinkIndices.has(i))
        .style("opacity", 1);

      // Specific Effect for Hovered Node (Scale + Glow)
      d3.select(this)
        .attr("transform", `translate(${d.x},${d.y}) scale(1.15)`)
        .style("filter", "url(#glow)");
        
    }).on("mouseleave", function (event, d: any) {
      isHovering = false;
      hoveredNodeId = null;
      
      // Reset Opacities
      node.style("opacity", 1).style("filter", null);
      link.style("opacity", 1)
          .attr("stroke", "#475569")
          .attr("stroke-width", 1.5);
      
      // Reset Label Opacity
      linkLabels.style("opacity", 1);

      // Reset Transform (via d3 select mostly for instant reaction if sim stopped)
      d3.select(this)
        .attr("transform", `translate(${d.x},${d.y}) scale(1)`);
    });

    // Render Node Shapes
    node.each(function(d) {
      const el = d3.select(this);
      
      // Decoration Glow
      el.append("circle").attr("r", 40).attr("fill", "#000").attr("opacity", 0.3).attr("filter", "blur(10px)");

      if (d.group === 'entity') {
        el.append("rect")
          .attr("width", 140).attr("height", 60)
          .attr("x", -70).attr("y", -30)
          .attr("rx", 4)
          .attr("fill", "#1e293b") 
          .attr("stroke", "#60a5fa") 
          .attr("stroke-width", 2);
        el.append("rect").attr("width", 4).attr("height", 60).attr("x", -70).attr("y", -30).attr("fill", "#60a5fa");
      } else if (d.group === 'process') {
        el.append("circle")
          .attr("r", 45)
          .attr("fill", "#1e293b")
          .attr("stroke", "#34d399") 
          .attr("stroke-width", 2);
        el.append("circle").attr("r", 40).attr("fill", "none").attr("stroke", "#34d399").attr("stroke-opacity", 0.3).attr("stroke-width", 1);
      } else if (d.group === 'store') {
        const w = 120, h = 70;
        const path = `M ${-w/2},${-h/2 + 10} v ${h - 20} a ${w/2},10 0 0 0 ${w},0 v -${h - 20} a ${w/2},10 0 0 0 -${w},0 z`;
        const topOval = `M ${-w/2},${-h/2 + 10} a ${w/2},10 0 0 1 ${w},0 a ${w/2},10 0 0 1 -${w},0`;
        el.append("path").attr("d", path).attr("fill", "#1e293b").attr("stroke", "#fbbf24").attr("stroke-width", 2);
        el.append("path").attr("d", topOval).attr("fill", "#1e293b").attr("stroke", "#fbbf24").attr("stroke-width", 2);
      }

      const text = el.append("text")
        .attr("dy", 4)
        .attr("text-anchor", "middle")
        .attr("fill", "#f1f5f9")
        .attr("font-size", "11px")
        .attr("font-weight", "600")
        .attr("pointer-events", "none")
        .style("text-shadow", "0 1px 3px rgba(0,0,0,0.9)");

      const words = d.label.split(/\s+/);
      if (words.join(" ").length > 15 || words.length > 2) {
         const mid = Math.ceil(words.length / 2);
         text.append("tspan").attr("x", 0).attr("dy", -6).text(words.slice(0, mid).join(" "));
         text.append("tspan").attr("x", 0).attr("dy", 14).text(words.slice(mid).join(" "));
      } else {
         text.text(d.label);
      }
    });

    const getIntersection = (node: any, lookAt: any) => {
       const dx = lookAt.x - node.x;
       const dy = lookAt.y - node.y;
       const angle = Math.atan2(dy, dx);
       let dist = 0;
       if (node.group === 'process') {
           dist = 45 + 6; 
       } else if (node.group === 'entity') {
           const w = 140, h = 60;
           const absCos = Math.abs(Math.cos(angle));
           const absSin = Math.abs(Math.sin(angle));
           dist = (w/2) * absSin <= (h/2) * absCos ? (w/2) / (absCos || 1) : (h/2) / (absSin || 1);
           dist += 6; 
       } else if (node.group === 'store') {
           const w = 120, h = 70;
           const absCos = Math.abs(Math.cos(angle));
           const absSin = Math.abs(Math.sin(angle));
           dist = (w/2) * absSin <= (h/2) * absCos ? (w/2) / (absCos || 1) : (h/2) / (absSin || 1);
           dist += 6;
       }
       return { x: node.x + Math.cos(angle) * dist, y: node.y + Math.sin(angle) * dist };
    };

    // --- 5. Simulation Tick ---
    simulation.on("tick", () => {
      // Boundary Logic
      const boundaryNames = Array.from(new Set(nodes.map(n => n.boundary).filter(b => b && b !== 'Unknown')));
      boundaryGroup.selectAll("*").remove();
      boundaryNames.forEach(bName => {
          if (!bName) return;
          const bNodes = nodes.filter(n => n.boundary === bName);
          if (bNodes.length === 0) return;
          const padding = 30;
          const minX = Math.min(...bNodes.map(n => n.x as number)) - padding;
          const maxX = Math.max(...bNodes.map(n => n.x as number)) + padding;
          const minY = Math.min(...bNodes.map(n => n.y as number)) - padding;
          const maxY = Math.max(...bNodes.map(n => n.y as number)) + padding;

          if (maxX > minX && maxY > minY) {
            const bGroup = boundaryGroup.append("g");
            bGroup.append("rect")
                .attr("x", minX).attr("y", minY)
                .attr("width", maxX - minX).attr("height", maxY - minY)
                .attr("fill", "none")
                .attr("stroke", "#64748b")
                .attr("stroke-dasharray", "4,4")
                .attr("stroke-width", 1)
                .attr("rx", 8);
            bGroup.append("text")
                .attr("x", minX + 10).attr("y", minY - 8)
                .text(bName.toUpperCase())
                .attr("fill", "#94a3b8")
                .attr("font-size", "10px")
                .attr("font-weight", "bold")
                .attr("letter-spacing", "1px");
          }
      });

      link
        .attr("x1", (d: any) => getIntersection(d.source, d.target).x)
        .attr("y1", (d: any) => getIntersection(d.source, d.target).y)
        .attr("x2", (d: any) => getIntersection(d.target, d.source).x)
        .attr("y2", (d: any) => getIntersection(d.target, d.source).y);

      linkLabels.attr("transform", (d: any) => {
          const start = getIntersection(d.source, d.target);
          const end = getIntersection(d.target, d.source);
          return `translate(${(start.x + end.x) / 2}, ${(start.y + end.y) / 2})`;
      });
      
      linkLabels.each(function(d: any) {
          const g = d3.select(this);
          const text = g.select("text");
          const rect = g.select("rect");
          const textNode = text.node() as SVGTextElement | null;
          
          if (d.label && textNode) {
              try {
                  const bbox = textNode.getBBox();
                  rect.attr("x", bbox.x - 6)
                      .attr("y", bbox.y - 3)
                      .attr("width", bbox.width + 12)
                      .attr("height", bbox.height + 6);
              } catch (e) { }
          } else {
               // If no label text, always hide
               g.style("opacity", 0);
          }
      });

      // Robust transform update that respects hover state even during simulation ticks
      node.attr("transform", function(d: any) {
          const isThisHovered = (d.id === hoveredNodeId);
          const scale = isThisHovered ? " scale(1.15)" : "";
          return `translate(${d.x},${d.y})${scale}`;
      });
    });

    return () => {
      simulation.stop();
    };

  }, [data, dimensions]);

  return (
    <div ref={containerRef} className="w-full h-full relative overflow-hidden bg-slate-950 rounded-lg shadow-inner group" aria-label="DFD Graph">
       <div className="absolute top-4 left-4 flex flex-col gap-2 z-10 pointer-events-none opacity-90">
          <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">DFD Structure</h3>
          <div className="flex items-center gap-2 text-[10px] text-slate-400 bg-slate-900/80 px-3 py-1.5 rounded border border-slate-800 backdrop-blur-sm">
             <div className="w-2 h-2 bg-blue-400 rounded-sm"></div> Entities (Left)
          </div>
          <div className="flex items-center gap-2 text-[10px] text-slate-400 bg-slate-900/80 px-3 py-1.5 rounded border border-slate-800 backdrop-blur-sm">
             <div className="w-2 h-2 bg-emerald-400 rounded-full"></div> Processes (Center)
          </div>
          <div className="flex items-center gap-2 text-[10px] text-slate-400 bg-slate-900/80 px-3 py-1.5 rounded border border-slate-800 backdrop-blur-sm">
             <div className="w-2 h-2 bg-amber-400 rounded-sm"></div> Data Stores (Right)
          </div>
       </div>
       
       <div className="absolute bottom-4 right-4 z-10 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
          <div className="text-[10px] text-slate-500 bg-slate-900/90 px-3 py-1.5 rounded border border-slate-800 backdrop-blur-sm">
             Scroll to Zoom • Drag Node to Pin • Hover to Highlight
          </div>
       </div>

       <svg ref={svgRef} width="100%" height="100%" className="cursor-grab active:cursor-grabbing block touch-none" role="img" aria-label="Data Flow Diagram" tabIndex={0} />
    </div>
  );
};

export default DFDGraph;