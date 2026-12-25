/** Relatório em PDF (A4), com medidas, plano, cardápio, compras e treino. */
import { jsPDF } from 'jspdf';
import { bold, display, regular } from '../../assets/fontes-pdf';
import type { Ruler, Tone } from '../body/faixas';
import { foodName, shoppingList, type DayMenu } from '../plan/cardapio';
import { homePortion, portion } from '../plan/alimentos';
import { SLOT_LABEL } from '../plan/pratos';
import type { TrainingPlan } from '../plan/treino';
import { sinceText } from '../report/metricas';
import { scoreLabel } from '../report/nota';
import { duration, marginText, type Overview } from '../report/relatorio';
import { clock, fullDate, num, WEEKDAYS } from '../util';
import { GOAL_LABEL, walkText } from './texto';

type RGB = [number, number, number];
const INK: RGB = [22, 21, 15];
const SOFT: RGB = [94, 92, 82];
const LINE: RGB = [222, 220, 210];
const YELLOW: RGB = [255, 200, 20];
const TONE: Record<Tone, RGB> = { bom: [30, 132, 73], atencao: [201, 104, 0], alerta: [196, 38, 28], baixo: [38, 103, 196] };
const TINT: Record<Tone, RGB> = { bom: [184, 226, 200], atencao: [252, 214, 160], alerta: [246, 190, 184], baixo: [190, 212, 246] };

const W = 210;
const H = 297;
const M = 16;
const CW = W - 2 * M;

type Style = { size?: number; font?: 'normal' | 'bold' | 'display'; color?: RGB; align?: 'left' | 'right' | 'center'; width?: number; leading?: number };

class Sheet {
  readonly doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  y = M;

  constructor() {
    const d = this.doc;
    d.addFileToVFS('r.ttf', regular);
    d.addFileToVFS('b.ttf', bold);
    d.addFileToVFS('x.ttf', display);
    d.addFont('r.ttf', 'Sofia', 'normal');
    d.addFont('b.ttf', 'Sofia', 'bold');
    d.addFont('x.ttf', 'SofiaX', 'normal');
  }

  private use(s: Style): number {
    const size = s.size ?? 10;
    const d = this.doc;
    if (s.font === 'display') d.setFont('SofiaX', 'normal');
    else d.setFont('Sofia', s.font ?? 'normal');
    d.setFontSize(size);
    d.setTextColor(...(s.color ?? INK));
    return size * 0.3528 * (s.leading ?? 1.28);
  }

  /** Escreve em (x, y) = linha de base da primeira linha. Devolve a altura ocupada. */
  at(text: string, x: number, y: number, s: Style = {}): number {
    const lh = this.use(s);
    const lines = s.width ? (this.doc.splitTextToSize(text, s.width) as string[]) : [text];
    lines.forEach((l, i) => this.doc.text(l, x, y + i * lh, { align: s.align ?? 'left' }));
    return lines.length * lh;
  }
  height(text: string, s: Style & { width: number }): number {
    const lh = this.use(s);
    return (this.doc.splitTextToSize(text, s.width) as string[]).length * lh;
  }
  /** Parágrafo no fluxo da página. */
  p(text: string, s: Style = {}, after = 2): void {
    const width = s.width ?? CW;
    this.room(this.height(text, { ...s, width }));
    const lh = this.use(s);
    this.y += this.at(text, M, this.y + lh * 0.75, { ...s, width }) + after;
  }
  h2(text: string, need = 30): void {
    this.room(12 + need);
    if (this.y > M + 3) this.y += 5;
    this.at(text, M, this.y + 5, { size: 15, font: 'bold' });
    this.y += 9.5;
  }
  room(h: number): void {
    if (this.y + h > H - 18) this.page();
  }
  page(): void {
    this.doc.addPage();
    this.y = M + 2;
  }
  line(y: number, x0 = M, x1 = W - M): void {
    this.doc.setDrawColor(...LINE);
    this.doc.setLineWidth(0.2);
    this.doc.line(x0, y, x1, y);
  }
  /** Marcas de trena de `x0` a `x1`; `step` em mm, com traço maior a cada cinco e a cada dez. */
  ticks(x0: number, x1: number, base: number, step: number, up: boolean, color: RGB = INK): void {
    this.doc.setDrawColor(...color);
    const n = Math.floor((x1 - x0) / step + 0.001);
    for (let i = 0; i <= n; i++) {
      const long = i % 10 === 0 ? 4.4 : i % 5 === 0 ? 3.2 : 1.9;
      this.doc.setLineWidth(i % 10 === 0 ? 0.35 : 0.2);
      const x = x0 + i * step;
      this.doc.line(x, base, x, base + (up ? -long : long));
    }
  }
  ruler(r: Ruler, at: number, x: number, y: number, w: number): void {
    const d = this.doc;
    const px = (v: number) => x + ((Math.min(r.max, Math.max(r.min, v)) - r.min) / (r.max - r.min)) * w;
    let from = r.min;
    for (const b of r.bands) {
      const to = Math.min(b.upTo, r.max);
      d.setFillColor(...TINT[b.tone]);
      if (to > from) d.rect(px(from), y, Math.max(0.3, px(to) - px(from) - 0.5), 2.6, 'F');
      from = to;
    }
    const p = px(at);
    d.setDrawColor(...INK);
    d.setLineWidth(0.7);
    d.line(p, y - 1.3, p, y + 3.9);
  }
  dot(tone: Tone, x: number, y: number): void {
    this.doc.setFillColor(...TONE[tone]);
    this.doc.circle(x, y, 1, 'F');
  }
}

/** Onde começar página nova: o menor número de páginas, com a mais cheia o mais folgada possível. */
export function split(heights: number[], limit: number): number[] {
  const n = heights.length;
  const sum = (a: number, b: number) => heights.slice(a, b).reduce((x, y) => x + y, 0);
  const best = (from: number, pages: number): { worst: number; at: number[] } => {
    if (pages === 1) return { worst: sum(from, n), at: [] };
    let win = { worst: Infinity, at: [] as number[] };
    for (let cut = from + 1; cut <= n - pages + 1; cut++) {
      const rest = best(cut, pages - 1);
      const worst = Math.max(sum(from, cut), rest.worst);
      // No empate, a página cheia vem primeiro.
      if (worst <= win.worst) win = { worst, at: [cut, ...rest.at] };
    }
    return win;
  };
  for (let pages = 1; pages < n; pages++) {
    const r = best(0, pages);
    if (r.worst <= limit) return r.at;
  }
  return heights.map((_, i) => i).slice(1);
}

export interface PdfInput {
  overview: Overview;
  menu: DayMenu[];
  training: TrainingPlan;
  now: Date;
}

export function buildPdf({ overview: o, menu, training, now }: PdfInput): ArrayBuffer {
  const s = new Sheet();
  const d = s.doc;
  const p = o.profile;
  d.setProperties({ title: 'Relatório corporal', creator: 'Prumo' });

  // Capa
  d.setFillColor(...YELLOW);
  d.rect(0, 0, W + 1, 38, 'F');
  s.at('Prumo', M, 19, { size: 34, font: 'display' });
  s.at('Relatório corporal', M, 26.5, { size: 11, font: 'bold' });
  const when = new Date(o.latest.at);
  s.at(p.name || 'Meu relatório', W - M, 17, { size: 12, font: 'bold', align: 'right' });
  s.at(`Pesagem de ${fullDate(when)}, ${clock(when)}`, W - M, 22.5, { size: 9.5, align: 'right' });
  s.at(`${o.age} anos, ${num(p.heightCm / 100, 2)} m`, W - M, 27, { size: 9.5, align: 'right' });
  s.ticks(0, W, 38, 2, true);
  s.y = 48;

  s.p(o.headline, { size: 20, font: 'bold', leading: 1.15 }, 2.5);
  for (const t of o.summary) s.p(t, { size: 10.5, leading: 1.38 }, 1.6);

  if (!o.limited) {
    s.y += 5;
    const x1 = M + 46;
    const top = s.y;
    s.at('Nota geral', M, top + 3.5, { size: 9.5, color: SOFT });
    s.at(String(o.score.total), M, top + 18, { size: 44, font: 'display' });
    const nw = (d.setFont('SofiaX', 'normal'), d.setFontSize(44), d.getTextWidth(String(o.score.total)));
    s.at('de 100', M + nw + 2, top + 18, { size: 10, color: SOFT });
    s.at(scoreLabel(o.score.total), M, top + 24.5, { size: 10.5, font: 'bold' });
    o.score.parts.forEach((x, i) => {
      const y = top + 3 + i * 7.2;
      s.at(x.label, x1, y + 0.8, { size: 9.5, font: 'bold' });
      s.at(x.why, x1 + 33, y + 0.8, { size: 8.5, color: SOFT });
      s.at(`${Math.round(x.points)} de ${Math.round(x.max)}`, W - M, y + 0.8, { size: 9, align: 'right' });
      d.setFillColor(236, 235, 228);
      d.rect(x1, y + 2.1, W - M - x1, 1.1, 'F');
      d.setFillColor(...INK);
      d.rect(x1, y + 2.1, (W - M - x1) * x.level, 1.1, 'F');
    });
    s.y = top + Math.max(28, o.score.parts.length * 7.2 + 2);
  }

  s.h2('O que fazer primeiro');
  o.priorities.forEach((x, i) => {
    const tw = CW - 10;
    const h = 6 + s.height(x.why, { size: 9.5, width: tw }) + x.how.reduce((a, t) => a + s.height(t, { size: 9.5, width: tw - 4 }) + 0.6, 0) + s.height(x.goal, { size: 9.5, font: 'bold', width: tw }) + 5;
    s.room(h);
    s.at(String(i + 1), M, s.y + 6, { size: 24, font: 'display' });
    s.at(x.title, M + 10, s.y + 4, { size: 11.5, font: 'bold' });
    let y = s.y + 8.6;
    y += s.at(x.why, M + 10, y, { size: 9.5, color: SOFT, width: tw }) + 0.6;
    for (const t of x.how) {
      d.setFillColor(...INK);
      d.rect(M + 10, y - 1.5, 1.6, 0.4, 'F');
      y += s.at(t, M + 14, y, { size: 9.5, width: tw - 4 }) + 0.6;
    }
    y += s.at(x.goal, M + 10, y + 0.4, { size: 9.5, font: 'bold', width: tw });
    s.y = y + 3;
    if (i < o.priorities.length - 1) s.line(s.y - 1.6, M + 10);
  });

  // Medidas
  const shown = o.block === 'transtorno' ? [] : o.limited ? o.metrics.filter((m) => m.key === 'peso') : o.metrics;
  if (shown.length) {
    s.h2('Medidas', 60);
    for (const m of shown) {
      s.room(13);
      const y = s.y;
      s.at(m.label, M, y + 5, { size: 10.5, font: 'bold' });
      if (m.sub) s.at(m.sub, M, y + 9.2, { size: 8.5, color: SOFT });
      s.at(m.text, M + 66, y + 7.4, { size: 20, font: 'display', align: 'right' });
      s.at(m.unit, M + 67.2, y + 7.4, { size: 9, color: SOFT });
      if (m.ruler && m.at !== undefined && m.band) {
        s.ruler(m.ruler, m.at, M + 82, y + 3.2, 58);
        s.dot(m.band.tone, M + 146, y + 4.4);
        s.at(m.band.label, M + 148.6, y + 5.4, { size: 9, font: 'bold' });
      }
      if (m.sincePrevious) s.at(sinceText(m.sincePrevious), M + 148.6, y + 9.4, { size: 8, color: SOFT });
      s.y += 12;
      s.line(s.y - 0.4);
    }
    s.y += 2;
    if (o.change && !o.limited) s.p(`Em ${o.change.days} dias: ${o.change.text}`, { size: 10, font: 'bold' });
    if (!o.limited) s.p(marginText(o), { size: 9, color: SOFT });
  }

  if (o.alerts.length) {
    s.h2('Atenção', 14);
    for (const a of o.alerts) {
      const h = 5.5 + s.height(a.text, { size: 9.5, width: CW - 6 });
      s.room(h + 3);
      s.dot('alerta', M + 1.2, s.y + 2.8);
      s.at(a.title, M + 5, s.y + 4, { size: 10.5, font: 'bold' });
      s.y += 8.4 + s.at(a.text, M + 5, s.y + 8.4, { size: 9.5, width: CW - 6 }) - 1;
    }
  }

  // Plano e treino
  if (!o.limited && o.diet) {
    const e = o.energy;
    s.h2('Seu plano');
    const cells: [string, string, string][] = [
      ['Calorias', num(e.kcal, 0), 'kcal'], ['Proteína', String(e.proteinG), 'g'], ['Carboidrato', String(e.carbG), 'g'], ['Gordura', String(e.fatG), 'g'], ['Água', num(e.waterMl / 1000), 'litros'],
    ];
    cells.forEach(([label, v, unit], i) => {
      const x = M + (CW / cells.length) * i;
      s.at(label, x, s.y + 3, { size: 9, color: SOFT });
      s.at(v, x, s.y + 12.5, { size: 25, font: 'display' });
      const w = (d.setFont('SofiaX', 'normal'), d.setFontSize(25), d.getTextWidth(v));
      s.at(unit, x + w + 1.2, s.y + 12.5, { size: 9, color: SOFT });
    });
    s.y += 18;
    const weeks = o.projection.weeks;
    s.p(
      `Gasto estimado: ${num(e.tdee, 0)} kcal por dia. Objetivo: ${GOAL_LABEL[o.goal].toLowerCase()}.` +
        (Math.abs(o.targets.goalKg - o.body.weightKg) >= 0.5 ? ` Meta: ${num(o.targets.goalKg)} kg${weeks ? `, em cerca de ${duration(weeks)}` : ''}.` : ''),
      { size: 10 },
    );
  }
  const rowOf = (i: number) => 13 + 4.8 * Math.max(training.workouts[i].items.length, training.workouts[i + 1]?.items.length ?? 0);
  const closing = [walkText(training), training.progression, ...training.notes].filter(Boolean);
  const text = { size: 9.5, width: CW } as const;
  s.h2('Treino da semana', 12 + training.workouts.reduce((a, _, i) => a + (i % 2 ? 0 : rowOf(i)), 0) + closing.reduce((a, t) => a + s.height(t, text) + 2, 0));
  training.week.forEach((id, i) => {
    const x = M + (CW / 7) * i;
    const w = training.workouts.find((y) => y.id === id);
    s.at(WEEKDAYS[i], x, s.y + 3, { size: 9, color: SOFT });
    s.at(w ? w.nome : training.walk.days[i] ? 'Caminhada' : 'Descanso', x, s.y + 7.5, { size: 9.5, font: w ? 'bold' : 'normal' });
  });
  s.y += 12;
  training.workouts.forEach((w, i) => {
    const col = i % 2;
    const x = M + col * (CW / 2 + 3);
    s.at(w.nome, x, s.y + 4, { size: 11, font: 'bold' });
    s.at(`${w.foco}, ${w.minutes} min`, x + CW / 2 - 3, s.y + 4, { size: 8.5, color: SOFT, align: 'right' });
    w.items.forEach((it, j) => {
      const y = s.y + 9.5 + j * 4.8;
      s.at(it.ex.nome, x, y, { size: 9.5 });
      s.at(`${it.sets} × ${it.reps}`, x + CW / 2 - 3, y, { size: 9.5, font: 'bold', align: 'right' });
    });
    if (col === 1 || i === training.workouts.length - 1) s.y += rowOf(i - col);
  });
  for (const t of closing) s.p(t, { size: 9.5 });

  // Cardápio
  if (menu.length) {
    const r = { avoid: p.avoid };
    const body = { size: 8.4, width: CW - 34, leading: 1.16 } as const;
    const days = menu.map((day) => {
      const rows = day.meals.map((m) => {
        const items = m.items.map((i) => `${foodName(i.food, r)} (${o.limited ? homePortion(i.food, i.units) : portion(i.food, i.units).main})`).join(', ');
        return { m, items, h: 4.4 + s.height(items, body) + 0.8 };
      });
      return { day, rows, h: 9 + rows.reduce((a, x) => a + x.h, 0) };
    });
    const breaks = split(days.map((x) => x.h), H - 18 - (M + 2) - 9.5);
    days.forEach(({ day, rows }, n) => {
      if (n === 0 || breaks.includes(n)) {
        s.page();
        s.h2(n ? 'Cardápio da semana, continuação' : 'Cardápio da semana', 0);
      }
      s.at(WEEKDAYS[day.day], M, s.y + 4.2, { size: 12, font: 'bold' });
      if (!o.limited) s.at(`${num(day.total.kcal, 0)} kcal, ${num(day.total.p, 0)} g de proteína`, W - M, s.y + 4.2, { size: 9, color: SOFT, align: 'right' });
      s.y += 6;
      s.line(s.y);
      s.y += 1.2;
      for (const x of rows) {
        s.at(SLOT_LABEL[x.m.slot], M, s.y + 3.2, { size: 8.8, color: SOFT });
        s.at(x.m.dish.nome, M + 34, s.y + 3.2, { size: 9.8, font: 'bold' });
        s.at(x.items, M + 34, s.y + 7, body);
        s.y += x.h;
      }
      s.y += 1.8;
    });

    s.page();
    s.h2('Lista de compras');
    s.p('Quantidades cruas para uma pessoa, para a semana inteira.', { size: 9.5, color: SOFT }, 3);
    const col = (CW - 10) / 2;
    const ys = [s.y, s.y];
    for (const a of shoppingList(menu, r)) {
      const h = 7 + a.itens.length * 4.7 + 4;
      const c = ys[0] <= ys[1] ? 0 : 1;
      const x = M + c * (col + 10);
      s.at(a.corredor, x, ys[c] + 4, { size: 11, font: 'bold' });
      a.itens.forEach((it, i) => {
        const y = ys[c] + 9.4 + i * 4.7;
        d.setDrawColor(...SOFT);
        d.setLineWidth(0.25);
        d.rect(x, y - 2.5, 2.7, 2.7);
        s.at(it.nome, x + 4.6, y, { size: 9.2 });
        s.at(it.quantidade, x + col, y, { size: 9.2, font: 'bold', align: 'right' });
      });
      ys[c] += h;
    }
  }

  const pages = d.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    d.setPage(i);
    s.line(H - 13);
    s.at(`Gerado pelo Prumo em ${fullDate(now)}. Não substitui avaliação médica ou de nutrição.`, M, H - 8.5, { size: 8, color: SOFT });
    s.at(`${i} de ${pages}`, W - M, H - 8.5, { size: 8, color: SOFT, align: 'right' });
  }
  return d.output('arraybuffer');
}
