import { useEffect, useRef, useCallback, useState } from 'react';
import * as d3 from 'd3';
import type { Drug, DrugInteraction } from '../types/drug';
import './GraphVisualization.css';

export interface GraphVisualizationProps {
  drugs: Drug[];
  interactions: DrugInteraction[];
  width?: number;
  height?: number;
  onNodeClick?: (drug: Drug, relatedInteractions: DrugInteraction[]) => void;
  showLabels?: boolean;
  enableZoom?: boolean;
  enableDrag?: boolean;
}

interface GraphNode extends d3.SimulationNodeDatum {
  id: string;
  name: string;
  drug: Drug;
  isCenter: boolean;
  severity?: 'high' | 'medium' | 'low';
  interactionCount: number;
}

interface GraphLink extends d3.SimulationLinkDatum<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
  severity: 'high' | 'medium' | 'low';
  interaction: DrugInteraction;
}

interface TooltipData {
  drug: Drug;
  interactions: DrugInteraction[];
  x: number;
  y: number;
}

export default function GraphVisualization({
  drugs,
  interactions,
  width = 800,
  height = 500,
  onNodeClick,
  showLabels = true,
  enableZoom = true,
  enableDrag = true,
}: GraphVisualizationProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [tooltip, setTooltip] = useState<TooltipData | null>(null);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);

  const getInteractionsForDrug = useCallback(
    (drugName: string): DrugInteraction[] => {
      return interactions.filter(
        (i) => i.drug1 === drugName || i.drug2 === drugName
      );
    },
    [interactions]
  );

  const getNodeSeverity = useCallback(
    (drugName: string): 'high' | 'medium' | 'low' | undefined => {
      const drugInteractions = getInteractionsForDrug(drugName);
      if (drugInteractions.some((i) => i.severity === 'high')) return 'high';
      if (drugInteractions.some((i) => i.severity === 'medium')) return 'medium';
      if (drugInteractions.some((i) => i.severity === 'low')) return 'low';
      return undefined;
    },
    [getInteractionsForDrug]
  );

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || drugs.length === 0) return;

    const containerWidth = containerRef.current.clientWidth || width;
    const containerHeight = height;

    // Clear previous graph
    d3.select(svgRef.current).selectAll('*').remove();

    // Prepare nodes
    const nodes: GraphNode[] = drugs.map((drug) => ({
      id: drug.id || drug.name,
      name: drug.name,
      drug,
      isCenter: false,
      severity: getNodeSeverity(drug.name),
      interactionCount: getInteractionsForDrug(drug.name).length,
    }));

    // Prepare links
    const links: GraphLink[] = interactions
      .map((interaction) => ({
        source: interaction.drug1,
        target: interaction.drug2,
        severity: interaction.severity,
        interaction,
      }))
      .filter(
        (link) =>
          drugs.some((d) => d.name === link.source) &&
          drugs.some((d) => d.name === link.target)
      );

    // Create SVG
    const svg = d3
      .select(svgRef.current)
      .attr('width', containerWidth)
      .attr('height', containerHeight)
      .attr('viewBox', [0, 0, containerWidth, containerHeight]);

    // Create main group for zoom/pan
    const g = svg.append('g').attr('class', 'graph-main-group');

    // Add zoom behavior
    if (enableZoom) {
      const zoom = d3
        .zoom<SVGSVGElement, unknown>()
        .scaleExtent([0.2, 4])
        .on('zoom', (event) => {
          g.attr('transform', event.transform);
        });

      svg.call(zoom);

      // Double-click to reset zoom
      svg.on('dblclick.zoom', () => {
        svg
          .transition()
          .duration(500)
          .call(zoom.transform, d3.zoomIdentity);
      });
    }

    // Color scale for severity
    const severityColors = {
      high: '#c62828',
      medium: '#ef6c00',
      low: '#2e7d32',
      none: '#90caf9',
    };

    // Node size scale based on interaction count
    const nodeSizeScale = d3
      .scaleLinear()
      .domain([0, d3.max(nodes, (d) => d.interactionCount) || 10])
      .range([15, 40]);

    // Create force simulation
    const simulation = d3
      .forceSimulation<GraphNode>(nodes)
      .force(
        'link',
        d3
          .forceLink<GraphNode, GraphLink>(links)
          .id((d) => d.id)
          .distance(120)
      )
      .force('charge', d3.forceManyBody().strength(-400))
      .force('center', d3.forceCenter(containerWidth / 2, containerHeight / 2))
      .force(
        'collision',
        d3.forceCollide<GraphNode>().radius((d) => nodeSizeScale(d.interactionCount) + 10)
      )
      .force('cluster', forceCluster(nodes, links));

    // Draw links
    const link = g
      .append('g')
      .attr('class', 'links')
      .selectAll('line')
      .data(links)
      .join('line')
      .attr('stroke', (d) => severityColors[d.severity])
      .attr('stroke-width', (d) =>
        d.severity === 'high' ? 4 : d.severity === 'medium' ? 3 : 2
      )
      .attr('stroke-opacity', 0.7)
      .attr('stroke-dasharray', (d) => (d.severity === 'low' ? '5,5' : '0'));

    // Add link labels for high severity interactions
    const linkLabels = g
      .append('g')
      .attr('class', 'link-labels')
      .selectAll('text')
      .data(links.filter((l) => l.severity === 'high'))
      .join('text')
      .attr('class', 'link-label')
      .attr('text-anchor', 'middle')
      .attr('dy', -5)
      .attr('font-size', '10px')
      .attr('fill', '#c62828')
      .text('⚠️');

    // Draw nodes
    const node = g
      .append('g')
      .attr('class', 'nodes')
      .selectAll<SVGGElement, GraphNode>('g')
      .data(nodes)
      .join('g')
      .attr('class', 'node')
      .style('cursor', enableDrag ? 'pointer' : 'default');

    // Node circles
    node
      .append('circle')
      .attr('r', (d) => nodeSizeScale(d.interactionCount))
      .attr('fill', (d) =>
        d.severity ? severityColors[d.severity] : severityColors.none
      )
      .attr('stroke', (d) => (d.id === selectedNode ? '#1565c0' : 'white'))
      .attr('stroke-width', (d) => (d.id === selectedNode ? 4 : 2))
      .style('filter', 'drop-shadow(0 2px 4px rgba(0,0,0,0.2))');

    // Node labels
    if (showLabels) {
      node
        .append('text')
        .attr('class', 'node-label')
        .attr('text-anchor', 'middle')
        .attr('dy', (d) => nodeSizeScale(d.interactionCount) + 18)
        .attr('font-size', '12px')
        .attr('font-weight', '500')
        .attr('fill', '#333')
        .text((d) => d.name);
    }

    // Interaction count badge
    node
      .append('circle')
      .attr('class', 'interaction-badge')
      .attr('r', 10)
      .attr('cx', (d) => nodeSizeScale(d.interactionCount))
      .attr('cy', (d) => -nodeSizeScale(d.interactionCount))
      .attr('fill', '#666')
      .attr('stroke', 'white')
      .attr('stroke-width', 1);

    node
      .append('text')
      .attr('class', 'interaction-count')
      .attr('x', (d) => nodeSizeScale(d.interactionCount))
      .attr('y', (d) => -nodeSizeScale(d.interactionCount))
      .attr('text-anchor', 'middle')
      .attr('dy', 4)
      .attr('font-size', '9px')
      .attr('fill', 'white')
      .text((d) => (d.interactionCount > 99 ? '99+' : d.interactionCount));

    // Drag behavior
    if (enableDrag) {
      const drag = d3
        .drag<SVGGElement, GraphNode>()
        .on('start', (event, d) => {
          if (!event.active) simulation.alphaTarget(0.3).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on('drag', (event, d) => {
          d.fx = event.x;
          d.fy = event.y;
        })
        .on('end', (event, d) => {
          if (!event.active) simulation.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        });

      node.call(drag as never);
    }

    // Click event
    node.on('click', (event, d) => {
      event.stopPropagation();
      setSelectedNode(d.id === selectedNode ? null : d.id);
      const relatedInteractions = getInteractionsForDrug(d.name);
      if (onNodeClick) {
        onNodeClick(d.drug, relatedInteractions);
      }
    });

    // Mouse events for tooltip
    node
      .on('mouseenter', (event: MouseEvent, d: GraphNode) => {
        const relatedInteractions = getInteractionsForDrug(d.name);
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          setTooltip({
            drug: d.drug,
            interactions: relatedInteractions,
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          });
        }

        // Highlight connected links
        link.attr('stroke-opacity', (l) => {
          const source = typeof l.source === 'object' ? l.source.id : l.source;
          const target = typeof l.target === 'object' ? l.target.id : l.target;
          return source === d.id || target === d.id ? 1 : 0.2;
        });
      })
      .on('mouseleave', () => {
        setTooltip(null);
        link.attr('stroke-opacity', 0.7);
      });

    // Click on background to deselect
    svg.on('click', () => {
      setSelectedNode(null);
    });

    // Update positions on tick
    simulation.on('tick', () => {
      link
        .attr('x1', (d) => (d.source as GraphNode).x || 0)
        .attr('y1', (d) => (d.source as GraphNode).y || 0)
        .attr('x2', (d) => (d.target as GraphNode).x || 0)
        .attr('y2', (d) => (d.target as GraphNode).y || 0);

      linkLabels.attr(
        'transform',
        (d) =>
          `translate(${
            ((d.source as GraphNode).x || 0) +
            ((d.target as GraphNode).x || 0)
          ) / 2},${
            ((d.source as GraphNode).y || 0) +
            ((d.target as GraphNode).y || 0)
          } / 2)`
      );

      node.attr('transform', (d) => `translate(${d.x || 0},${d.y || 0})`);
    });

    return () => {
      simulation.stop();
    };
  }, [
    drugs,
    interactions,
    width,
    height,
    onNodeClick,
    showLabels,
    enableZoom,
    enableDrag,
    selectedNode,
    getInteractionsForDrug,
    getNodeSeverity,
  ]);

  if (drugs.length === 0) {
    return (
      <div className="graph-visualization empty">
        <p>暂无数据可展示</p>
      </div>
    );
  }

  return (
    <div className="graph-visualization" ref={containerRef}>
      <svg ref={svgRef} className="graph-svg"></svg>

      {tooltip && (
        <div
          className="graph-tooltip"
          style={{
            left: tooltip.x + 15,
            top: tooltip.y - 10,
          }}
        >
          <div className="tooltip-header">
            <span className="tooltip-drug-name">{tooltip.drug.name}</span>
            {tooltip.drug.category && (
              <span className="tooltip-category">{tooltip.drug.category}</span>
            )}
          </div>
          {tooltip.drug.genericName && (
            <div className="tooltip-row">
              <span className="tooltip-label">通用名：</span>
              <span>{tooltip.drug.genericName}</span>
            </div>
          )}
          {tooltip.drug.drugClass && (
            <div className="tooltip-row">
              <span className="tooltip-label">药物类别：</span>
              <span>{tooltip.drug.drugClass}</span>
            </div>
          )}
          <div className="tooltip-row">
            <span className="tooltip-label">相互作用数：</span>
            <span>{tooltip.interactions.length}</span>
          </div>
          {tooltip.interactions.length > 0 && (
            <div className="tooltip-interactions">
              <span className="tooltip-label">高风险：</span>
              <span className="severity-high">
                {tooltip.interactions.filter((i) => i.severity === 'high').length}
              </span>
              <span className="severity-divider">|</span>
              <span className="tooltip-label">中风险：</span>
              <span className="severity-medium">
                {tooltip.interactions.filter((i) => i.severity === 'medium').length}
              </span>
              <span className="severity-divider">|</span>
              <span className="tooltip-label">低风险：</span>
              <span className="severity-low">
                {tooltip.interactions.filter((i) => i.severity === 'low').length}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="graph-legend">
        <span className="legend-title">风险等级：</span>
        <span className="legend-item">
          <span className="legend-color high"></span>高风险
        </span>
        <span className="legend-item">
          <span className="legend-color medium"></span>中风险
        </span>
        <span className="legend-item">
          <span className="legend-color low"></span>低风险
        </span>
        <span className="legend-divider">|</span>
        <span className="legend-item">
          <span className="legend-color none"></span>其他
        </span>
      </div>

      <div className="graph-controls">
        <span className="control-hint">拖拽节点移动 | 滚轮缩放 | 双击重置</span>
      </div>
    </div>
  );
}

// Custom force to cluster related nodes
function forceCluster(
  nodes: GraphNode[],
  links: GraphLink[]
): d3.Force<GraphNode, undefined> {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  return () => {
    links.forEach((link) => {
      const source = nodeMap.get(
        typeof link.source === 'string' ? link.source : link.source.id
      );
      const target = nodeMap.get(
        typeof link.target === 'string' ? link.target : link.target.id
      );

      if (source && target && source !== target) {
        const dx = (target.x || 0) - (source.x || 0);
        const dy = (target.y || 0) - (source.y || 0);
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist > 150) {
          const force = 0.02;
          source.vx = (source.vx || 0) + dx * force;
          source.vy = (source.vy || 0) + dy * force;
          target.vx = (target.vx || 0) - dx * force;
          target.vy = (target.vy || 0) - dy * force;
        }
      }
    });
  };
}
