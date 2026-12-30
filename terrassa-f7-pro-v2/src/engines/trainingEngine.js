/**
 * Motor puro de Modo Entrenamiento (Ejercicios F7 S12C + Cronómetro de series) — Terrassa F7 Pro v2.29.
 * 100% offline, sin efectos secundarios y completamente aislado de las actas de partido oficial.
 * Coordenadas normalizadas en (0..1, 0..1):
 *   x: 0 (portería propia) → 1 (portería rival)
 *   y: 0 (banda izquierda) → 1 (banda derecha)
 */

import { uuidv4 } from '../utils/ids.js';

export const TRAINING_CATEGORIES = [
  { id: 'ALL', label: 'Todos', color: '#94a3b8' },
  { id: 'CAL', label: 'Calentamiento', color: '#22c55e' },
  { id: 'POS', label: 'Posesión / Salida', color: '#38bdf8' },
  { id: 'ATA', label: 'Finalización / Bandas', color: '#f59e0b' },
  { id: 'TRA', label: 'Transiciones', color: '#f97316' },
  { id: 'ABP', label: 'Balón parado', color: '#a855f7' },
];

export const TRAINING_SERIES_PRESETS = [2, 3, 4, 5];
export const TRAINING_WORK_PRESETS_SEC = [120, 180, 240, 300];
export const TRAINING_REST_PRESETS_SEC = [30, 45, 60, 90];

export const TRAINING_DRILLS = [
  {
    id: 'drill_ron_4v2',
    code: 'ENT-CAL-01',
    category: 'CAL',
    title: 'Rondo 4+1 vs 2 con cambio de orientación',
    playersNeeded: '7–10 jug.',
    series: 3,
    workSec: 180,
    restSec: 45,
    material: '4 conos · 2 petos · 4 balones',
    objective: 'Activar primer toque, perfil corporal orientado y pase tenso al pie alejado.',
    coachingPoints: [
      'Recibe abierto mirando el siguiente pase antes de controlar.',
      'Si roban los 2 de dentro, transición inmediata al cuadrado.',
      'Máximo 2 toques para subir velocidad de circulación.',
    ],
    spokenIntro:
      'Ejercicio de calentamiento: rondo cuatro más uno contra dos en zona central. Cuatro por fuera y un apoyo por dentro buscan diez pases seguidos con máximo dos toques. Perfil abierto antes de recibir y pase tenso al pie alejado.',
    layout: {
      ball: { x: 0.44, y: 0.30 },
      cones: [
        { x: 0.36, y: 0.24, color: '#f97316' },
        { x: 0.36, y: 0.76, color: '#f97316' },
        { x: 0.64, y: 0.24, color: '#f97316' },
        { x: 0.64, y: 0.76, color: '#f97316' },
      ],
      zones: [
        { x0: 0.36, y0: 0.24, x1: 0.64, y1: 0.76, color: '#22c55e', label: 'RONDO 4+1v2', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'DI', x: 0.42, y: 0.25 },
        { slot: 'DD', x: 0.42, y: 0.75 },
        { slot: 'C',  x: 0.50, y: 0.50 },
        { slot: 'EI', x: 0.60, y: 0.26 },
        { slot: 'ED', x: 0.60, y: 0.74 },
        { slot: 'DC', x: 0.66, y: 0.50 },
        { slot: 'P',  x: 0.14, y: 0.50 },
      ],
      awayTokens: [
        { number: 1, x: 0.48, y: 0.38 },
        { number: 2, x: 0.54, y: 0.62 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.42, y: 0.28 }, end: { x: 0.49, y: 0.48 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.51, y: 0.51 }, end: { x: 0.59, y: 0.72 }, color: '#38bdf8' },
      ],
    },
  },
  {
    id: 'drill_sal_4v3',
    code: 'ENT-POS-01',
    category: 'POS',
    title: 'Salida de balón 4+P vs 3 bajo presión alta',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 240,
    restSec: 60,
    material: '6 conos (2 miniporterías) · 3 petos · balones en portería',
    objective: 'Superar primera línea de presión saliendo con portero y conectando con las 2 porterías de conos en medio campo.',
    coachingPoints: [
      'Akon ofrece siempre ángulo fuera de la sombra del punta rival.',
      'Defensas laterales bien abiertos tocando línea de banda.',
      'Si cierran centro, fijar fuera y buscar tercer hombre interior.',
    ],
    spokenIntro:
      'Ejercicio de salida de balón: portero más cuatro defensores contra tres atacantes en presión alta. Objetivo: sacar limpio desde atrás y conducir o pasar a través de una de las dos porterías de conos en medio campo.',
    layout: {
      ball: { x: 0.10, y: 0.50 },
      cones: [
        { x: 0.56, y: 0.14, color: '#eab308' },
        { x: 0.56, y: 0.28, color: '#eab308' },
        { x: 0.56, y: 0.72, color: '#eab308' },
        { x: 0.56, y: 0.86, color: '#eab308' },
      ],
      zones: [
        { x0: 0.04, y0: 0.08, x1: 0.56, y1: 0.92, color: '#38bdf8', label: 'ZONA SALIDA', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.07, y: 0.50 },
        { slot: 'DI', x: 0.21, y: 0.14 },
        { slot: 'C',  x: 0.19, y: 0.50 },
        { slot: 'DD', x: 0.21, y: 0.86 },
        { slot: 'MC', x: 0.35, y: 0.48 },
        { slot: 'EI', x: 0.48, y: 0.21 },
        { slot: 'ED', x: 0.48, y: 0.79 },
      ],
      awayTokens: [
        { number: 9,  x: 0.31, y: 0.50 },
        { number: 7,  x: 0.35, y: 0.24 },
        { number: 11, x: 0.35, y: 0.76 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.09, y: 0.52 }, end: { x: 0.20, y: 0.82 }, color: '#facc15' },
        { type: 'line', start: { x: 0.23, y: 0.84 }, end: { x: 0.34, y: 0.52 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.36, y: 0.49 }, end: { x: 0.47, y: 0.76 }, color: '#22c55e' },
      ],
    },
  },
  {
    id: 'drill_ban_2x1',
    code: 'ENT-ATA-01',
    category: 'ATA',
    title: 'Superioridad 2×1 en banda y centro al 2.º palo',
    playersNeeded: '7–10 jug.',
    series: 4,
    workSec: 180,
    restSec: 45,
    material: '4 conos de carril · 2 petos · balones en banda',
    objective: 'Generar ventaja numérica exterior mediante pared o desdoblamiento y atacar primer palo, segundo palo y punto de penalti.',
    coachingPoints: [
      'Extremo fija al lateral rival hacia dentro para abrir el pasillo exterior.',
      'Delantero ataca primer palo arrastrando y extremo opuesto entra al segundo.',
      'Centro raso tenso atrás si el portero rival cierra el área pequeña.',
    ],
    spokenIntro:
      'Ejercicio de ataque por banda: dos contra uno en carril derecho con pared o desdoblamiento, buscando centro raso o al segundo palo. Delantero al primer palo, extremo opuesto al segundo y medio centro a la frontal.',
    layout: {
      ball: { x: 0.58, y: 0.84 },
      cones: [
        { x: 0.52, y: 0.68, color: '#f97316' },
        { x: 0.74, y: 0.68, color: '#f97316' },
        { x: 0.52, y: 0.94, color: '#f97316' },
        { x: 0.74, y: 0.94, color: '#f97316' },
      ],
      zones: [
        { x0: 0.52, y0: 0.68, x1: 0.88, y1: 0.95, color: '#f59e0b', label: '2×1 BANDA', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.12, y: 0.50 },
        { slot: 'DD', x: 0.56, y: 0.84 },
        { slot: 'ED', x: 0.71, y: 0.76 },
        { slot: 'DC', x: 0.74, y: 0.50 },
        { slot: 'EI', x: 0.72, y: 0.28 },
        { slot: 'MC', x: 0.58, y: 0.48 },
        { slot: 'DI', x: 0.42, y: 0.34 },
      ],
      awayTokens: [
        { number: 1, x: 0.92, y: 0.50 },
        { number: 3, x: 0.68, y: 0.82 },
        { number: 4, x: 0.79, y: 0.54 },
      ],
      vectors: [
        { type: 'curve', start: { x: 0.58, y: 0.85 }, control: { x: 0.71, y: 0.92 }, end: { x: 0.82, y: 0.84 }, color: '#38bdf8' },
        { type: 'line', start: { x: 0.81, y: 0.82 }, end: { x: 0.82, y: 0.36 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.72, y: 0.28 }, end: { x: 0.84, y: 0.35 }, color: '#22c55e' },
      ],
    },
  },
  {
    id: 'drill_ole_3v2',
    code: 'ENT-TRA-01',
    category: 'TRA',
    title: 'Oleadas rápidas 3 vs 2 + repliegue tras tiro',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 240,
    restSec: 60,
    material: '2 conos de salida · balones en medio campo · petos',
    objective: 'Resolver ataques en superioridad en menos de 8 segundos y cambiar el chip inmediatamente a defender la oleada contraria.',
    coachingPoints: [
      'Quien conduce fija al central rival antes de soltar el pase.',
      'Los dos acompañantes abren carriles distintos sin cruzarse.',
      'En cuanto sale el tiro, esprint atrás para cerrar el pasillo central.',
    ],
    spokenIntro:
      'Ejercicio de transiciones en oleadas tres contra dos. El equipo atacante debe finalizar en menos de ocho segundos fijando al defensa central y abriendo bandas. Nada más terminar la acción, repliegue rápido para defender la siguiente oleada.',
    layout: {
      ball: { x: 0.50, y: 0.50 },
      cones: [
        { x: 0.48, y: 0.16, color: '#f97316' },
        { x: 0.48, y: 0.84, color: '#f97316' },
      ],
      zones: [
        { x0: 0.48, y0: 0.12, x1: 0.94, y1: 0.88, color: '#f97316', label: '3v2 < 8s', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.08, y: 0.50 },
        { slot: 'MC', x: 0.50, y: 0.50 },
        { slot: 'EI', x: 0.52, y: 0.22 },
        { slot: 'ED', x: 0.52, y: 0.78 },
        { slot: 'DC', x: 0.42, y: 0.50 },
        { slot: 'DI', x: 0.26, y: 0.34 },
        { slot: 'DD', x: 0.26, y: 0.66 },
      ],
      awayTokens: [
        { number: 1, x: 0.92, y: 0.50 },
        { number: 4, x: 0.74, y: 0.38 },
        { number: 5, x: 0.74, y: 0.62 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.52, y: 0.50 }, end: { x: 0.68, y: 0.50 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.54, y: 0.22 }, end: { x: 0.78, y: 0.24 }, color: '#22c55e' },
        { type: 'dashed', start: { x: 0.54, y: 0.78 }, end: { x: 0.78, y: 0.76 }, color: '#22c55e' },
      ],
    },
  },
  {
    id: 'drill_pos_4v4',
    code: 'ENT-POS-02',
    category: 'POS',
    title: 'Posesión 4 vs 4 + 2 comodines (plantilla completa)',
    playersNeeded: '10 jug.',
    series: 3,
    workSec: 300,
    restSec: 60,
    material: '6 conos · 4 petos rojos · 4 azules · 2 amarillos',
    objective: 'Conservar balón encontrando al comodín libre en banda y cambiar de lado rápido cuando se acumula presión.',
    coachingPoints: [
      'Comodines siempre a distinta altura en los carriles exteriores.',
      'Después de dar pase al comodín, ofrecer apoyo interior de cara.',
      'Cada cambio de lado con éxito vale 1 punto extra.',
    ],
    spokenIntro:
      'Posesión cuatro contra cuatro más dos comodines exteriores, ideal para los diez jugadores. Buscamos conservar el balón y sumar un punto cada vez que conectamos de un comodín de banda al comodín opuesto pasando por dentro.',
    layout: {
      ball: { x: 0.48, y: 0.22 },
      cones: [
        { x: 0.26, y: 0.14, color: '#38bdf8' },
        { x: 0.26, y: 0.86, color: '#38bdf8' },
        { x: 0.74, y: 0.14, color: '#38bdf8' },
        { x: 0.74, y: 0.86, color: '#38bdf8' },
      ],
      zones: [
        { x0: 0.26, y0: 0.14, x1: 0.74, y1: 0.86, color: '#38bdf8', label: '4v4 + 2 COM', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.12, y: 0.50 },
        { slot: 'DI', x: 0.50, y: 0.14 },
        { slot: 'DD', x: 0.50, y: 0.86 },
        { slot: 'C',  x: 0.36, y: 0.42 },
        { slot: 'MC', x: 0.50, y: 0.50 },
        { slot: 'EI', x: 0.62, y: 0.34 },
        { slot: 'ED', x: 0.62, y: 0.66 },
      ],
      awayTokens: [
        { number: 2, x: 0.38, y: 0.60 },
        { number: 3, x: 0.46, y: 0.34 },
        { number: 4, x: 0.56, y: 0.58 },
        { number: 5, x: 0.64, y: 0.48 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.50, y: 0.18 }, end: { x: 0.50, y: 0.47 }, color: '#facc15' },
        { type: 'line', start: { x: 0.51, y: 0.52 }, end: { x: 0.50, y: 0.82 }, color: '#22c55e' },
      ],
    },
  },
  {
    id: 'drill_fin_1v1',
    code: 'ENT-ATA-02',
    category: 'ATA',
    title: 'Duelo 1 vs 1 en diagonal y disparo con Akon',
    playersNeeded: '6–10 jug.',
    series: 3,
    workSec: 180,
    restSec: 45,
    material: '4 conos (puertas) · 6 balones en frontal',
    objective: 'Potenciar el desborde en 1 contra 1, cambio de ritmo y tiro rápido a portería con participación activa del portero.',
    coachingPoints: [
      'Conducir atacando el pie adelantado del defensa para provocar el desequilibrio.',
      'Armar pierna rápido nada más superar el cono de área.',
      'Defensor orienta hacia banda sin meter el pie a la primera finta.',
    ],
    spokenIntro:
      'Ejercicio de uno contra uno y finalización. El atacante sale por puerta de conos en diagonal buscando desborde y tiro rápido ante el portero. El defensa debe aguantar perfilado y cerrar el disparo interior.',
    layout: {
      ball: { x: 0.54, y: 0.24 },
      cones: [
        { x: 0.54, y: 0.18, color: '#f59e0b' },
        { x: 0.54, y: 0.30, color: '#f59e0b' },
        { x: 0.54, y: 0.70, color: '#f59e0b' },
        { x: 0.54, y: 0.82, color: '#f59e0b' },
      ],
      zones: [
        { x0: 0.62, y0: 0.20, x1: 0.90, y1: 0.80, color: '#f59e0b', label: 'ZONA TIRO', shape: 'ellipse' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.92, y: 0.50 },
        { slot: 'EI', x: 0.54, y: 0.24 },
        { slot: 'ED', x: 0.54, y: 0.76 },
        { slot: 'DC', x: 0.44, y: 0.24 },
        { slot: 'MC', x: 0.44, y: 0.76 },
        { slot: 'DI', x: 0.68, y: 0.38 },
        { slot: 'DD', x: 0.68, y: 0.62 },
      ],
      awayTokens: [],
      vectors: [
        { type: 'curve', start: { x: 0.56, y: 0.26 }, control: { x: 0.66, y: 0.28 }, end: { x: 0.76, y: 0.42 }, color: '#facc15' },
        { type: 'line', start: { x: 0.77, y: 0.43 }, end: { x: 0.90, y: 0.49 }, color: '#ef4444' },
      ],
    },
  },
  {
    id: 'drill_pre_5s',
    code: 'ENT-TRA-02',
    category: 'TRA',
    title: 'Presión tras pérdida 5 segundos en campo rival',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 240,
    restSec: 60,
    material: '4 conos de zona 3/4 · petos · 4 balones',
    objective: 'Reaccionar inmediatamente al perder el balón cerrando líneas de pase en 5 segundos para robar cerca de portería rival.',
    coachingPoints: [
      'El más cercano al balón frena la salida; los dos siguientes tapan pase interior.',
      'Si robamos antes de 5 segundos y marcamos, el gol vale doble.',
      'Si nos superan, repliegue veloz al bloque medio sin perseguir en fila.',
    ],
    spokenIntro:
      'Ejercicio de presión tras pérdida de cinco segundos en campo rival. Al perder la pelota, el jugador más cercano aprieta al poseedor y los compañeros cierran pases interiores. Robo y gol antes de cinco segundos vale doble.',
    layout: {
      ball: { x: 0.68, y: 0.52 },
      cones: [
        { x: 0.56, y: 0.14, color: '#ef4444' },
        { x: 0.56, y: 0.86, color: '#ef4444' },
      ],
      zones: [
        { x0: 0.56, y0: 0.16, x1: 0.88, y1: 0.84, color: '#ef4444', label: 'ROBO 5 s', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.14, y: 0.50 },
        { slot: 'DI', x: 0.46, y: 0.28 },
        { slot: 'DD', x: 0.46, y: 0.72 },
        { slot: 'MC', x: 0.58, y: 0.50 },
        { slot: 'EI', x: 0.68, y: 0.28 },
        { slot: 'DC', x: 0.74, y: 0.50 },
        { slot: 'ED', x: 0.68, y: 0.72 },
      ],
      awayTokens: [
        { number: 1, x: 0.92, y: 0.50 },
        { number: 4, x: 0.70, y: 0.54 },
        { number: 2, x: 0.78, y: 0.24 },
        { number: 3, x: 0.78, y: 0.76 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.73, y: 0.50 }, end: { x: 0.70, y: 0.53 }, color: '#ef4444' },
        { type: 'dashed', start: { x: 0.68, y: 0.28 }, end: { x: 0.76, y: 0.26 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.68, y: 0.72 }, end: { x: 0.76, y: 0.74 }, color: '#facc15' },
      ],
    },
  },
  {
    id: 'drill_abp_cor',
    code: 'ENT-ABP-01',
    category: 'ABP',
    title: 'Ensayo de córner ofensivo + vigilancia defensiva',
    playersNeeded: '7–10 jug.',
    series: 2,
    workSec: 300,
    restSec: 60,
    material: '2 conos de referencia en palos · balones en esquina',
    objective: 'Mecanizar señales de córner (1.er palo, 2.º palo y raso frontal) manteniendo siempre 2 jugadores en vigilancia.',
    coachingPoints: [
      'Lanzador levanta el brazo cuando todos están colocados; sincronizar la carrera.',
      'Dos cierres atrás siempre vigilando el despeje y al punta rival.',
      'Alternar 3 lanzamientos por banda derecha y 3 por banda izquierda.',
    ],
    spokenIntro:
      'Ensayo de balón parado: córner ofensivo con remate al primer palo, arrastre al segundo y rechace en la frontal. Dos jugadores quedan en vigilancia atrás para cortar cualquier contraataque.',
    layout: {
      ball: { x: 0.96, y: 0.94 },
      cones: [
        { x: 0.87, y: 0.42, color: '#a855f7' },
        { x: 0.87, y: 0.58, color: '#a855f7' },
      ],
      zones: [
        { x0: 0.78, y0: 0.34, x1: 0.94, y1: 0.66, color: '#a855f7', label: 'ZONA REMATE', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.18, y: 0.50 },
        { slot: 'DI', x: 0.54, y: 0.34 },
        { slot: 'DD', x: 0.54, y: 0.66 },
        { slot: 'MC', x: 0.72, y: 0.52 },
        { slot: 'DC', x: 0.81, y: 0.58 },
        { slot: 'EI', x: 0.80, y: 0.38 },
        { slot: 'ED', x: 0.95, y: 0.92 },
      ],
      awayTokens: [
        { number: 1, x: 0.94, y: 0.50 },
        { number: 4, x: 0.86, y: 0.56 },
        { number: 5, x: 0.86, y: 0.44 },
        { number: 9, x: 0.58, y: 0.50 },
      ],
      vectors: [
        { type: 'curve', start: { x: 0.95, y: 0.92 }, control: { x: 0.91, y: 0.72 }, end: { x: 0.85, y: 0.44 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.80, y: 0.38 }, end: { x: 0.86, y: 0.44 }, color: '#22c55e' },
        { type: 'dashed', start: { x: 0.81, y: 0.58 }, end: { x: 0.87, y: 0.58 }, color: '#38bdf8' },
      ],
    },
  },
];

export function getTrainingDrillById(id) {
  return TRAINING_DRILLS.find((d) => d.id === id) || TRAINING_DRILLS[0];
}

export function filterTrainingDrills(category = 'ALL', sessionIds = []) {
  if (category === 'SESSION') {
    const set = new Set(sessionIds || []);
    return TRAINING_DRILLS.filter((d) => set.has(d.id));
  }
  if (!category || category === 'ALL') return [...TRAINING_DRILLS];
  return TRAINING_DRILLS.filter((d) => d.category === category);
}

export function estimateSessionDurationMin(sessionIds = []) {
  const drills = (sessionIds || [])
    .map((id) => TRAINING_DRILLS.find((d) => d.id === id))
    .filter(Boolean);
  const totalSec = drills.reduce((acc, d) => {
    const s = Math.max(1, Number(d.series) || 3);
    const w = Math.max(30, Number(d.workSec) || 180);
    const r = Math.max(0, Number(d.restSec) || 45);
    return acc + s * w + Math.max(0, s - 1) * r;
  }, 0);
  return Math.round(totalSec / 60);
}

/**
 * Adapta los slots del ejercicio a los jugadores reales disponibles de la plantilla S12C.
 */
export function resolveDrillToPlayers(drill, players = []) {
  const list = Array.isArray(players) ? players : [];
  const avail = list.filter((p) => p.available !== false && p.callupStatus !== 'absent');
  const pool = avail.length >= 7 ? avail : list;
  const used = new Set();

  const homeTokens = (drill?.layout?.homeSlots || []).map((st, idx) => {
    // 1) Exact primaryPos match, 2) secondaryPos match, 3) first unused player
    let pick =
      pool.find((p) => !used.has(p.id) && (p.primaryPos || p.primarySlot) === st.slot) ||
      pool.find((p) => !used.has(p.id) && Array.isArray(p.secondaryPos) && p.secondaryPos.includes(st.slot)) ||
      pool.find((p) => !used.has(p.id)) ||
      null;
    if (pick) used.add(pick.id);
    return {
      id: `tr_h_${idx}`,
      slot: st.slot,
      x: st.x,
      y: st.y,
      playerId: pick?.id || null,
    };
  });

  const awayTokens = (drill?.layout?.awayTokens || []).map((a, idx) => ({
    id: `tr_a_${idx}`,
    number: a.number ?? idx + 1,
    slot: `R${a.number ?? idx + 1}`,
    x: a.x,
    y: a.y,
  }));

  const extraItems = (drill?.layout?.cones || []).map((c, idx) => ({
    id: `tr_cone_${idx}_${uuidv4().slice(0, 4)}`,
    type: 'cone',
    x: c.x,
    y: c.y,
    color: c.color || '#f97316',
  }));

  const zones = (drill?.layout?.zones || []).map((z, idx) => ({
    id: `tr_zone_${idx}_${uuidv4().slice(0, 4)}`,
    ...z,
  }));

  const vectors = (drill?.layout?.vectors || []).map((v, idx) => ({
    id: `tr_vec_${idx}_${uuidv4().slice(0, 4)}`,
    type: v.type || 'line',
    start: { ...v.start },
    control: v.control ? { ...v.control } : null,
    end: { ...v.end },
    color: v.color || '#facc15',
    width: 4,
    dash: v.type === 'dashed',
    arrowHead: true,
  }));

  return {
    homeTokens,
    awayTokens,
    extraItems,
    zones,
    vectors,
    ball: drill?.layout?.ball ? { ...drill.layout.ball } : { x: 0.5, y: 0.5 },
  };
}

/**
 * Crea el estado inicial del cronómetro de series para un ejercicio.
 */
export function createTrainingTimerState({
  drillId,
  series = 3,
  workSec = 180,
  restSec = 45,
  autoStart = false,
  nowMs = Date.now(),
} = {}) {
  const s = Math.max(1, Math.min(10, Math.round(Number(series) || 3)));
  const w = Math.max(15, Math.min(1200, Math.round(Number(workSec) || 180)));
  const r = Math.max(0, Math.min(600, Math.round(Number(restSec) || 45)));
  return {
    drillId: drillId || TRAINING_DRILLS[0].id,
    totalSeries: s,
    currentSeries: 1,
    workSec: w,
    restSec: r,
    phase: 'work', // 'work' | 'rest' | 'done'
    remainingSec: w,
    running: Boolean(autoStart),
    lastTickAt: autoStart ? nowMs : null,
    warned10: false,
  };
}

/**
 * Avanza de forma pura el cronómetro de series y devuelve eventos de transición / voz.
 */
export function tickTrainingTimer(timer, nowMs = Date.now()) {
  if (!timer || !timer.running || timer.phase === 'done') {
    return { timer, remainingSec: timer ? Math.max(0, timer.remainingSec) : 0, cue: null };
  }
  const dt = timer.lastTickAt ? Math.max(0, (nowMs - timer.lastTickAt) / 1000) : 0;
  let rem = Math.max(0, (Number(timer.remainingSec) || 0) - dt);
  timer.remainingSec = rem;
  timer.lastTickAt = nowMs;

  if (rem > 0 && rem <= 10 && !timer.warned10) {
    timer.warned10 = true;
    return {
      timer,
      remainingSec: Math.ceil(rem),
      cue: {
        kind: 'warn10',
        speech: timer.phase === 'work' ? 'Últimos diez segundos de trabajo.' : 'Diez segundos para la siguiente serie.',
      },
    };
  }

  if (rem <= 0) {
    return advanceTrainingTimerPhase(timer, nowMs);
  }

  return { timer, remainingSec: Math.ceil(rem), cue: null };
}

export function advanceTrainingTimerPhase(timer, nowMs = Date.now()) {
  if (!timer || timer.phase === 'done') {
    return { timer, remainingSec: 0, cue: null };
  }
  timer.warned10 = false;
  if (timer.phase === 'work') {
    if (timer.currentSeries >= timer.totalSeries) {
      timer.phase = 'done';
      timer.remainingSec = 0;
      timer.running = false;
      timer.lastTickAt = null;
      return {
        timer,
        remainingSec: 0,
        cue: {
          kind: 'done',
          speech: 'Ejercicio completado. Buen trabajo equipo.',
        },
      };
    }
    if (timer.restSec > 0) {
      timer.phase = 'rest';
      timer.remainingSec = timer.restSec;
      timer.lastTickAt = timer.running ? nowMs : null;
      return {
        timer,
        remainingSec: timer.restSec,
        cue: {
          kind: 'rest_start',
          speech: `Tiempo. Descanso de ${timer.restSec} segundos.`,
        },
      };
    }
    timer.currentSeries += 1;
    timer.phase = 'work';
    timer.remainingSec = timer.workSec;
    timer.lastTickAt = timer.running ? nowMs : null;
    return {
      timer,
      remainingSec: timer.workSec,
      cue: {
        kind: 'work_start',
        speech: `Empieza la serie ${timer.currentSeries} de ${timer.totalSeries}.`,
      },
    };
  }

  // phase === 'rest' -> next work series
  timer.currentSeries += 1;
  timer.phase = 'work';
  timer.remainingSec = timer.workSec;
  timer.lastTickAt = timer.running ? nowMs : null;
  return {
    timer,
    remainingSec: timer.workSec,
    cue: {
      kind: 'work_start',
      speech: `Empieza la serie ${timer.currentSeries} de ${timer.totalSeries}.`,
    },
  };
}

export function formatTrainingClock(sec) {
  const s = Math.max(0, Math.ceil(Number(sec) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
