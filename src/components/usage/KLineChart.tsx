'use client';

import { useEffect, useRef, useState } from 'react';
import type { KlineBucket } from '@/lib/usage/aggregate';

interface Props {
  buckets: KlineBucket[];
  dimension: 'cost' | 'tokens';
}

/* Petrol palette fallbacks — live values are read from CSS variables so
 * the canvas follows the active color scheme (light: petrol, dark: mint teal). */
const FALLBACK = {
  up: '#FF8A5C',       // --color-accent (terracotta signal)
  down: '#6FD3D8',     // --color-primary (mint teal signal)
  highlight: '#EDF4F3', // --color-text-heading
  muted: '#8AA0A0',    // --color-text-muted
  grid: '#233032',     // --color-divider
};

function readToken(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

export function KLineChart({ buckets, dimension }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<{ x: number; y: number; bucket: KlineBucket } | null>(null);
  const [width, setWidth] = useState(300);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const rect = container.getBoundingClientRect();
      setWidth(rect.width);
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(rect.width, 10);
      const h = 300;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const UP = readToken('--color-accent', FALLBACK.up);
      const DOWN = readToken('--color-primary', FALLBACK.down);
      const HIGHLIGHT = readToken('--color-text-heading', FALLBACK.highlight);
      const MUTED = readToken('--color-text-muted', FALLBACK.muted);
      const GRID = readToken('--color-divider', FALLBACK.grid);

      if (buckets.length === 0) {
        ctx.fillStyle = MUTED;
        ctx.font = '12px "IBM Plex Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('No data in this range', w / 2, h / 2);
        return;
      }

      let min = Infinity;
      let max = -Infinity;
      for (const b of buckets) {
        min = Math.min(min, b.low);
        max = Math.max(max, b.high);
      }
      if (min === max) {
        if (min === 0) { min = 0; max = 1; }
        else { min *= 0.9; max *= 1.1; }
      }
      const pad = (max - min) * 0.1;
      min -= pad;
      max += pad;

      const plotW = w - 8;
      const plotH = h - 8;
      const xStep = plotW / buckets.length;
      const candleW = Math.max(Math.min(xStep * 0.6, 40), 2);
      const yOf = (v: number) => 4 + plotH - ((v - min) / (max - min)) * plotH;

      // Hairline instrument grid
      ctx.strokeStyle = GRID;
      ctx.lineWidth = 1;
      for (let g = 0; g <= 4; g++) {
        const y = Math.round(4 + (plotH * g) / 4) + 0.5;
        ctx.beginPath();
        ctx.moveTo(4, y);
        ctx.lineTo(4 + plotW, y);
        ctx.stroke();
      }

      buckets.forEach((b, i) => {
        const x = 4 + xStep * i + xStep / 2;
        const color = b.close >= b.open ? UP : DOWN;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, yOf(b.high));
        ctx.lineTo(x, yOf(b.low));
        ctx.stroke();
        const top = yOf(Math.max(b.open, b.close));
        const height = Math.max(Math.abs(yOf(b.open) - yOf(b.close)), 1);
        ctx.fillStyle = color;
        ctx.fillRect(x - candleW / 2, top, candleW, height);
      });

      const lx = 4 + plotW - xStep / 2;
      ctx.strokeStyle = HIGHLIGHT;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(lx - candleW / 2 - 2, 2, candleW + 4, plotH);
    };

    draw();
    setHover(null);
    const ro = new ResizeObserver(draw);
    ro.observe(container);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', draw);
    return () => {
      ro.disconnect();
      media.removeEventListener('change', draw);
    };
  }, [buckets]);

  const onMove = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || buckets.length === 0) return;
    const relX = e.clientX - rect.left - 4;
    const xStep = (rect.width - 8) / buckets.length;
    const idx = Math.max(0, Math.min(buckets.length - 1, Math.floor(relX / xStep)));
    const bucket = buckets[idx];
    setHover({ x: e.clientX - rect.left, y: e.clientY - rect.top, bucket });
  };

  const fmt = (v: number) => (dimension === 'cost' ? `$${v.toFixed(4)}` : String(Math.round(v)));

  return (
    <div ref={containerRef} data-testid="usage-kline-chart" className="relative">
      <canvas
        ref={canvasRef}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        className="block w-full"
      />
      {hover && (
        <div
          className="data pointer-events-none absolute max-w-md rounded-md border border-card-border bg-card px-2.5 py-1.5 text-[11px] text-text-body shadow-lg"
          style={{
            left: Math.min(hover.x, width - 220),
            top: Math.max(hover.y - 40, 4),
          }}
        >
          {new Date(hover.bucket.start).toLocaleString()} · O {fmt(hover.bucket.open)} / H {fmt(hover.bucket.high)} / L {fmt(hover.bucket.low)} / C {fmt(hover.bucket.close)} · n={hover.bucket.count}
        </div>
      )}
    </div>
  );
}
