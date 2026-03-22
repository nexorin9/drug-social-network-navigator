import { useEffect, useRef } from 'react';
import * as d3 from 'd3';
import type { Drug, DrugInteraction } from '../types/drug';
import './DrugGraph.css';

interface DrugGraphProps {
  centerDrug: Drug;
  interactions: DrugInteraction[];
}

interface GraphNode extends d3.SimulationNodeDatum {
  id: string;
  name: string;
  isCenter: boolean;
  severity?: 'high' | 'medium' | 'low';
}

interface GraphLink extends d3.SimulationLinkDatum<GraphNode> {
  severity: 'high' | 'medium' | 'low';
}

export default function DrugGraph({ centerDrug, interactions }: DrugGraphProps) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || interactions.length === 0) return;

    // Clear previous graph
    d3.select(svgRef.current).selectAll('*').remove();

    const width = svgRef.current.clientWidth || 500;
    const height = 400;

    // Prepare nodes and links
    const nodes: GraphNode[] = [
      { id: centerDrug.id || centerDrug.name, name: centerDrug.name, isCenter: true },
    ];

    const linkedDrugNames = new Set<string>();
    const links: GraphLink[] = [];

    interactions.forEach((interaction) => {
      const otherDrug =
        interaction.drug1 === centerDrug.name
          ? interaction.drug2
          : interaction.drug1;

      if (!linkedDrugNames.has(otherDrug)) {
        linkedDrugNames.add(otherDrug);
        nodes.push({
          id: otherDrug,
          name: otherDrug,
          isCenter: false,
          severity: interaction.severity,
        });
      }

      links.push({
        source: centerDrug.id || centerDrug.name,
        target: otherDrug,
        severity: interaction.severity,
      });
    });

    // Limit to first 15 interactions for readability
    const limitedNodes = nodes.slice(0, 16);
    const limitedLinks = links.slice(0, 15);

    // Create SVG
    const svg = d3
      .select(svgRef.current)
      .attr('width', width)
      .attr('height', height)
      .attr('viewBox', [0, 0, width, height]);

    // Add zoom behavior
    const g = svg.append('g');

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    svg.call(d3.zoom<SVGSVGElement, unknown>().on('zoom', (event: any) => {
      g.attr('transform', event.transform);
    }) as any);

    // Color scale for severity
    const severityColors = {
      high: '#c62828',
      medium: '#ef6c00',
      low: '#2e7d32',
    };

    // Create force simulation
    const simulation = d3
      .forceSimulation<GraphNode>(limitedNodes)
      .force(
        'link',
        d3
          .forceLink<GraphNode, GraphLink>(limitedLinks)
          .id((d) => d.id)
          .distance(100)
      )
      .force('charge', d3.forceManyBody().strength(-300))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(40));

    // Draw links
    const link = g
      .append('g')
      .attr('class', 'links')
      .selectAll('line')
      .data(limitedLinks)
      .join('line')
      .attr('stroke', (d) => severityColors[d.severity])
      .attr('stroke-width', (d) => (d.severity === 'high' ? 3 : d.severity === 'medium' ? 2 : 1.5))
      .attr('stroke-opacity', 0.7);

    // Draw nodes
    const node = g
      .append('g')
      .attr('class', 'nodes')
      .selectAll<SVGGElement, GraphNode>('g')
      .data(limitedNodes)
      .join('g')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .call(d3.drag<SVGGElement, GraphNode>()
        .on('start', (event: any, d: GraphNode) => {
          if (!event.active) simulation.alphaTarget(0.3).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on('drag', (event: any, d: GraphNode) => {
          d.fx = event.x;
          d.fy = event.y;
        })
        .on('end', (event: any, d: GraphNode) => {
          if (!event.active) simulation.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        }) as any);

    // Node circles
    node
      .append('circle')
      .attr('r', (d) => (d.isCenter ? 30 : 20))
      .attr('fill', (d) => (d.isCenter ? '#1565c0' : d.severity ? severityColors[d.severity] : '#90caf9'))
      .attr('stroke', 'white')
      .attr('stroke-width', 2);

    // Node labels
    node
      .append('text')
      .text((d) => d.name)
      .attr('text-anchor', 'middle')
      .attr('dy', (d) => (d.isCenter ? 50 : 35))
      .attr('font-size', (d) => (d.isCenter ? '12px' : '10px'))
      .attr('fill', '#333');

    // Tooltip on hover
    node
      .on('mouseover', function (event: MouseEvent, d: GraphNode) {
        d3.select(this)
          .select('circle')
          .transition()
          .duration(200)
          .attr('r', d.isCenter ? 35 : 25);

        if (!d.isCenter) {
          const relatedInteraction = interactions.find(
            (i) =>
              (i.drug1 === centerDrug.name && i.drug2 === d.name) ||
              (i.drug2 === centerDrug.name && i.drug1 === d.name)
          );

          if (relatedInteraction) {
            const tooltip = d3
              .select('body')
              .append('div')
              .attr('class', 'graph-tooltip')
              .style('position', 'absolute')
              .style('left', event.pageX + 10 + 'px')
              .style('top', event.pageY - 10 + 'px')
              .style('background', 'white')
              .style('padding', '8px 12px')
              .style('border-radius', '6px')
              .style('box-shadow', '0 2px 8px rgba(0,0,0,0.15)')
              .style('font-size', '12px')
              .style('max-width', '200px')
              .style('z-index', '1000');

            tooltip
              .append('div')
              .style('font-weight', '600')
              .style('color', '#1565c0')
              .text(`${centerDrug.name} ↔ ${d.name}`);

            tooltip
              .append('div')
              .style('margin-top', '4px')
              .style('color', '#666')
              .text(relatedInteraction.description);
          }
        }
      })
      .on('mouseout', function (_, d: GraphNode) {
        d3.select(this)
          .select('circle')
          .transition()
          .duration(200)
          .attr('r', d.isCenter ? 30 : 20);

        d3.selectAll('.graph-tooltip').remove();
      });

    // Update positions on tick
    simulation.on('tick', () => {
      link
        .attr('x1', (d) => (d.source as GraphNode).x || 0)
        .attr('y1', (d) => (d.source as GraphNode).y || 0)
        .attr('x2', (d) => (d.target as GraphNode).x || 0)
        .attr('y2', (d) => (d.target as GraphNode).y || 0);

      node.attr('transform', (d) => `translate(${d.x || 0},${d.y || 0})`);
    });

    return () => {
      simulation.stop();
      d3.selectAll('.graph-tooltip').remove();
    };
  }, [centerDrug, interactions]);

  if (interactions.length === 0) {
    return (
      <div className="drug-graph empty-graph">
        <p>暂无相互作用数据可展示</p>
      </div>
    );
  }

  return (
    <div className="drug-graph">
      <h3>药物社交网络</h3>
      <div className="graph-container">
        <svg ref={svgRef} className="graph-svg"></svg>
      </div>
      <div className="graph-legend">
        <span className="legend-item">
          <span className="legend-color high"></span>高风险
        </span>
        <span className="legend-item">
          <span className="legend-color medium"></span>中风险
        </span>
        <span className="legend-item">
          <span className="legend-color low"></span>低风险
        </span>
        <span className="legend-item">
          <span className="legend-color center"></span>当前药物
        </span>
      </div>
    </div>
  );
}
