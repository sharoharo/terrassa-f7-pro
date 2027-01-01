/**
 * Motor puro de Modo Entrenamiento (46 ejercicios F7 S12C + Transiciones 5 min + Sesiones 75 min)
 * Terrassa F7 Pro v2.30 — 100% offline y aislado de actas oficiales de partido.
 *
 * Estructura real de sesión de 1 h 15 min (75 min):
 *   Bloque 1: Charla + Calentamiento / Juego (12–15 min)
 *   Transición 1 (5 min): Agua + Fuerza / Habilidad / Velocidad (mientras se monta el siguiente)
 *   Bloque 2: Dinámica 1 (12–16 min)
 *   Transición 2 (5 min): Agua + Fuerza / Habilidad / Velocidad
 *   Bloque 3: Dinámica 2 (12–16 min)
 *   Transición 3 (5 min): Agua + Fuerza / Habilidad / Velocidad
 *   Bloque 4: Dinámica 3 (12–16 min)
 *
 * Coordenadas normalizadas en (0..1, 0..1):
 *   x: 0 (portería propia) → 1 (portería rival)
 *   y: 0 (banda izquierda) → 1 (banda derecha)
 */

import { uuidv4 } from '../utils/ids.js';

export const TRAINING_CATEGORIES = [
  { id: 'ALL', label: 'Todos (46)', color: '#94a3b8' },
  { id: 'CAL', label: 'Calentamiento', color: '#22c55e' },
  { id: 'POS', label: 'Posesión / Salida', color: '#38bdf8' },
  { id: 'ATA', label: 'Ataque / Tiro', color: '#f59e0b' },
  { id: 'TRA', label: 'Transiciones', color: '#f97316' },
  { id: 'ABP', label: 'Balón parado', color: '#a855f7' },
  { id: 'POR', label: 'Portero (Akon)', color: '#06b6d4' },
  { id: 'DEF', label: 'Defensa', color: '#ef4444' },
  { id: 'SEG', label: '2.ª Jugada', color: '#eab308' },
  { id: 'PRE', label: 'Presión / Robo', color: '#ec4899' },
  { id: 'ABD', label: 'ABP Defensivo', color: '#6366f1' },
  { id: 'DEC', label: 'Decisiones / Aéreo', color: '#84cc16' },
  { id: 'TRS', label: '5m Agua + F/H/V', color: '#14b8a6' },
];

export const TRAINING_SERIES_PRESETS = [2, 3, 4, 5];
export const TRAINING_WORK_PRESETS_SEC = [120, 180, 240, 300];
export const TRAINING_REST_PRESETS_SEC = [30, 45, 60, 90];

export const TRAINING_DRILLS = [
  // ======================== CALENTAMIENTO / JUEGOS (12–15 min) ========================
  {
    id: 'drill_ron_4v2',
    code: 'CAL-01',
    category: 'CAL',
    title: 'Rondo 4+1 vs 2 con cambio de orientación',
    playersNeeded: '7–10 jug.',
    series: 3,
    workSec: 180,
    restSec: 45,
    material: '4 conos · 2 petos · 4 balones',
    objective: 'Activar primer toque, perfil corporal orientado y pase tenso al pie alejado en bloques cortos y dinámicos.',
    coachingPoints: [
      'Recibe abierto mirando el siguiente pase antes de controlar.',
      'Si roban los 2 de dentro, cambio rápido sin perder segundos.',
      'Máximo 2 toques para subir velocidad y diversión.',
    ],
    spokenIntro:
      'Calentamiento: rondo cuatro más uno contra dos en zona central. Cuatro por fuera y un apoyo por dentro buscan diez pases seguidos a máximo dos toques. Perfil abierto antes de recibir.',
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
    id: 'drill_cal_panuelo',
    code: 'CAL-02',
    category: 'CAL',
    title: 'Juego del pañuelo con conducción y tiro',
    playersNeeded: '8–10 jug.',
    series: 4,
    workSec: 150,
    restSec: 45,
    material: '4 conos · 2 equipos numerados · balones en centro',
    objective: 'Calentamiento lúdico de altísima motivación: salida explosiva al oír dorsal, duelo 1v1 y definición rápida.',
    coachingPoints: [
      'Mantener atención activa: podemos llamar 1 dorsal o 2 a la vez (2 vs 2).',
      'Primer toque hacia portería para ganar ventaja en carrera.',
      'Celebrar cada gol y rotar rápido para que nadie esté parado.',
    ],
    spokenIntro:
      'Juego de calentamiento: el pañuelo con balón. Dos equipos numerados en los laterales; al decir vuestro número salís a por el balón central y atacáis portería en duelo uno contra uno.',
    layout: {
      ball: { x: 0.50, y: 0.50 },
      cones: [
        { x: 0.46, y: 0.14, color: '#22c55e' },
        { x: 0.54, y: 0.14, color: '#22c55e' },
        { x: 0.46, y: 0.86, color: '#38bdf8' },
        { x: 0.54, y: 0.86, color: '#38bdf8' },
      ],
      zones: [
        { x0: 0.42, y0: 0.36, x1: 0.58, y1: 0.64, color: '#22c55e', label: 'BALÓN CENTRAL', shape: 'ellipse' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.92, y: 0.50 },
        { slot: 'EI', x: 0.46, y: 0.16 },
        { slot: 'DC', x: 0.50, y: 0.16 },
        { slot: 'ED', x: 0.54, y: 0.16 },
        { slot: 'DI', x: 0.42, y: 0.16 },
        { slot: 'DD', x: 0.58, y: 0.16 },
        { slot: 'MC', x: 0.36, y: 0.16 },
      ],
      awayTokens: [
        { number: 1, x: 0.46, y: 0.84 },
        { number: 2, x: 0.50, y: 0.84 },
        { number: 3, x: 0.54, y: 0.84 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.50, y: 0.20 }, end: { x: 0.49, y: 0.47 }, color: '#22c55e' },
        { type: 'line', start: { x: 0.50, y: 0.80 }, end: { x: 0.51, y: 0.53 }, color: '#38bdf8' },
        { type: 'dashed', start: { x: 0.52, y: 0.50 }, end: { x: 0.80, y: 0.50 }, color: '#facc15' },
      ],
    },
  },
  {
    id: 'drill_cal_cazadores',
    code: 'CAL-03',
    category: 'CAL',
    title: 'Cazadores y balones (protección y giro)',
    playersNeeded: '7–10 jug.',
    series: 3,
    workSec: 180,
    restSec: 45,
    material: '4 conos grandes · 1 balón por jugador · 2 petos cazadores',
    objective: 'Calentar conduciendo con cabeza levantada, protegiendo el balón con el cuerpo y cambiando de dirección.',
    coachingPoints: [
      'Conducir con el exterior del pie mirando los espacios libres.',
      'Si te acorralan, pisa el balón y gira protegiendo con el hombro.',
      'Al recuperar, el cazador cambia de rol al instante.',
    ],
    spokenIntro:
      'Juego de calentamiento: cazadores y balones. Todos conducís dentro del rectángulo protegiendo vuestra pelota mientras dos cazadores intentan tocarla y sacarla fuera. Cabeza levantada y giros rápidos.',
    layout: {
      ball: { x: 0.45, y: 0.42 },
      cones: [
        { x: 0.28, y: 0.16, color: '#22c55e' },
        { x: 0.28, y: 0.84, color: '#22c55e' },
        { x: 0.72, y: 0.16, color: '#22c55e' },
        { x: 0.72, y: 0.84, color: '#22c55e' },
      ],
      zones: [
        { x0: 0.28, y0: 0.16, x1: 0.72, y1: 0.84, color: '#22c55e', label: 'ZONA LIBRE', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.34, y: 0.50 },
        { slot: 'DI', x: 0.38, y: 0.26 },
        { slot: 'DD', x: 0.38, y: 0.74 },
        { slot: 'MC', x: 0.50, y: 0.48 },
        { slot: 'EI', x: 0.62, y: 0.28 },
        { slot: 'ED', x: 0.62, y: 0.72 },
        { slot: 'DC', x: 0.66, y: 0.50 },
      ],
      awayTokens: [
        { number: 1, x: 0.48, y: 0.30 },
        { number: 2, x: 0.54, y: 0.68 },
      ],
      vectors: [
        { type: 'curve', start: { x: 0.50, y: 0.48 }, control: { x: 0.56, y: 0.36 }, end: { x: 0.44, y: 0.28 }, color: '#facc15' },
        { type: 'curve', start: { x: 0.62, y: 0.72 }, control: { x: 0.70, y: 0.58 }, end: { x: 0.64, y: 0.44 }, color: '#22c55e' },
      ],
    },
  },
  {
    id: 'drill_cal_relevos',
    code: 'CAL-04',
    category: 'CAL',
    title: 'Relevos de pase, pared y control orientado',
    playersNeeded: '8–10 jug.',
    series: 4,
    workSec: 150,
    restSec: 45,
    material: '6 conos en Y · 4 balones',
    objective: 'Calentar técnica de pase, pared rápida y carrera en competición sana por equipos.',
    coachingPoints: [
      'Pide el balón con voz y brazos indicando a qué pie lo quieres.',
      'Control orientado en un toque hacia el siguiente cono.',
      'Rotación fluida: cada jugador sigue su pase.',
    ],
    spokenIntro:
      'Calentamiento técnico en Y: pase al pivote, pared rápida y control orientado para rodear el cono y volver al trote. Competición entre dos filas a ver quién completa antes diez rondas limpias.',
    layout: {
      ball: { x: 0.26, y: 0.50 },
      cones: [
        { x: 0.24, y: 0.50, color: '#22c55e' },
        { x: 0.48, y: 0.50, color: '#facc15' },
        { x: 0.70, y: 0.26, color: '#38bdf8' },
        { x: 0.70, y: 0.74, color: '#38bdf8' },
      ],
      zones: [
        { x0: 0.22, y0: 0.20, x1: 0.76, y1: 0.80, color: '#22c55e', label: 'CIRCUITO EN Y', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.14, y: 0.50 },
        { slot: 'C',  x: 0.24, y: 0.50 },
        { slot: 'MC', x: 0.48, y: 0.50 },
        { slot: 'EI', x: 0.70, y: 0.26 },
        { slot: 'ED', x: 0.70, y: 0.74 },
        { slot: 'DI', x: 0.20, y: 0.40 },
        { slot: 'DD', x: 0.20, y: 0.60 },
      ],
      awayTokens: [],
      vectors: [
        { type: 'line', start: { x: 0.26, y: 0.50 }, end: { x: 0.46, y: 0.50 }, color: '#facc15' },
        { type: 'line', start: { x: 0.50, y: 0.49 }, end: { x: 0.68, y: 0.28 }, color: '#38bdf8' },
        { type: 'dashed', start: { x: 0.50, y: 0.51 }, end: { x: 0.68, y: 0.72 }, color: '#22c55e' },
      ],
    },
  },

  // ======================== POSESIÓN Y SALIDA (12–15 min) ========================
  {
    id: 'drill_sal_4v3',
    code: 'POS-01',
    category: 'POS',
    title: 'Salida de balón 4+P vs 3 bajo presión alta',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 240,
    restSec: 60,
    material: '4 conos (2 miniporterías) · 3 petos · balones en portería',
    objective: 'Superar primera línea de presión saliendo con portero y atravesando una de las 2 porterías de conos en medio campo.',
    coachingPoints: [
      'Akon ofrece siempre ángulo fuera de la sombra del punta rival.',
      'Defensas laterales bien abiertos pisando línea de banda.',
      'Si cierran el centro, fijar fuera y buscar tercer hombre interior.',
    ],
    spokenIntro:
      'Dinámica de salida de balón: portero más cuatro defensores contra tres atacantes en presión alta. Objetivo: sacar limpio desde atrás y superar una de las dos porterías de conos en medio campo.',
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
    id: 'drill_pos_4v4',
    code: 'POS-02',
    category: 'POS',
    title: 'Posesión 4 vs 4 + 2 comodines exteriores',
    playersNeeded: '10 jug.',
    series: 3,
    workSec: 240,
    restSec: 60,
    material: '4 conos · 4 petos rojos · 4 azules · 2 amarillos',
    objective: 'Conservar balón encontrando al comodín libre en banda y cambiar de lado rápido cuando se acumula presión.',
    coachingPoints: [
      'Comodines siempre a distinta altura en carriles exteriores.',
      'Tras pasar al comodín, ofrecer apoyo interior de cara.',
      'Cada cambio de lado limpio de banda a banda vale 1 punto.',
    ],
    spokenIntro:
      'Posesión cuatro contra cuatro más dos comodines exteriores, ideal para los diez jugadores. Sumamos un punto cada vez que llevamos el balón de un comodín de banda al comodín del lado contrario pasando por dentro.',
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
    id: 'drill_pos_3zonas',
    code: 'POS-03',
    category: 'POS',
    title: 'Progresión por 3 carriles con tercer hombre',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 240,
    restSec: 60,
    material: '6 conos de carriles · petos · 4 balones',
    objective: 'Enseñar a ocupar los 3 carriles sin amontonarse y superar líneas jugando cara al delantero para habilitar al interior.',
    coachingPoints: [
      'Nunca más de 2 compañeros en el mismo carril vertical.',
      'Delantero ofrece apoyo de espaldas y deja de cara al medio.',
      'Al romper última línea, finalización libre ante portero.',
    ],
    spokenIntro:
      'Dinámica de progresión por tres carriles con tercer hombre. Mantenemos amplitud ocupando banda izquierda, centro y derecha; buscamos pase al punta de espaldas para dejar de cara y romper por fuera.',
    layout: {
      ball: { x: 0.24, y: 0.50 },
      cones: [
        { x: 0.30, y: 0.34, color: '#38bdf8' },
        { x: 0.30, y: 0.66, color: '#38bdf8' },
        { x: 0.66, y: 0.34, color: '#38bdf8' },
        { x: 0.66, y: 0.66, color: '#38bdf8' },
      ],
      zones: [
        { x0: 0.30, y0: 0.34, x1: 0.66, y1: 0.66, color: '#38bdf8', label: 'CARRIL INTERIOR', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.08, y: 0.50 },
        { slot: 'C',  x: 0.24, y: 0.50 },
        { slot: 'DI', x: 0.32, y: 0.18 },
        { slot: 'DD', x: 0.32, y: 0.82 },
        { slot: 'MC', x: 0.46, y: 0.50 },
        { slot: 'DC', x: 0.64, y: 0.50 },
        { slot: 'ED', x: 0.56, y: 0.84 },
      ],
      awayTokens: [
        { number: 1, x: 0.92, y: 0.50 },
        { number: 4, x: 0.56, y: 0.42 },
        { number: 5, x: 0.56, y: 0.58 },
        { number: 8, x: 0.38, y: 0.48 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.26, y: 0.50 }, end: { x: 0.62, y: 0.50 }, color: '#facc15' },
        { type: 'line', start: { x: 0.63, y: 0.51 }, end: { x: 0.48, y: 0.50 }, color: '#38bdf8' },
        { type: 'dashed', start: { x: 0.48, y: 0.52 }, end: { x: 0.72, y: 0.82 }, color: '#22c55e' },
      ],
    },
  },
  {
    id: 'drill_pos_porterias',
    code: 'POS-04',
    category: 'POS',
    title: 'Posesión 5 vs 5 a 4 miniporterías de conos',
    playersNeeded: '10 jug.',
    series: 3,
    workSec: 240,
    restSec: 60,
    material: '8 conos (4 miniporterías) · 5 petos · 4 balones',
    objective: 'Leer dónde está el espacio libre: cada equipo defiende 2 miniporterías y ataca las otras 2 para incentivar cambios de orientación.',
    coachingPoints: [
      'Si el rival cierra una portería, giro rápido hacia la del lado opuesto.',
      'Gol vale tanto pasando por la puerta a un compañero como conduciendo.',
      'Mantener distancia de cobertura para no regalar las 2 puertas.',
    ],
    spokenIntro:
      'Posesión cinco contra cinco con cuatro miniporterías de conos. Cada equipo ataca dos puertas abiertas en las esquinas; si cierran un lado, cambiamos rápido la orientación al lado libre.',
    layout: {
      ball: { x: 0.46, y: 0.44 },
      cones: [
        { x: 0.20, y: 0.16, color: '#22c55e' },
        { x: 0.20, y: 0.28, color: '#22c55e' },
        { x: 0.20, y: 0.72, color: '#22c55e' },
        { x: 0.20, y: 0.84, color: '#22c55e' },
        { x: 0.80, y: 0.16, color: '#f97316' },
        { x: 0.80, y: 0.28, color: '#f97316' },
        { x: 0.80, y: 0.72, color: '#f97316' },
        { x: 0.80, y: 0.84, color: '#f97316' },
      ],
      zones: [
        { x0: 0.20, y0: 0.12, x1: 0.80, y1: 0.88, color: '#38bdf8', label: '4 MINIPORTERÍAS', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'DI', x: 0.34, y: 0.24 },
        { slot: 'DD', x: 0.34, y: 0.76 },
        { slot: 'MC', x: 0.48, y: 0.48 },
        { slot: 'EI', x: 0.64, y: 0.26 },
        { slot: 'ED', x: 0.64, y: 0.74 },
      ],
      awayTokens: [
        { number: 2, x: 0.38, y: 0.44 },
        { number: 3, x: 0.42, y: 0.66 },
        { number: 4, x: 0.56, y: 0.38 },
        { number: 5, x: 0.62, y: 0.58 },
        { number: 6, x: 0.70, y: 0.48 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.48, y: 0.48 }, end: { x: 0.64, y: 0.74 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.65, y: 0.75 }, end: { x: 0.80, y: 0.78 }, color: '#22c55e' },
      ],
    },
  },

  // ======================== ATAQUE / BANDAS / TIRO (12–15 min) ========================
  {
    id: 'drill_ban_2x1',
    code: 'ATA-01',
    category: 'ATA',
    title: 'Superioridad 2×1 en banda y centro al 2.º palo',
    playersNeeded: '7–10 jug.',
    series: 4,
    workSec: 180,
    restSec: 45,
    material: '4 conos de carril · 2 petos · balones en banda',
    objective: 'Generar ventaja numérica exterior con pared o desdoblamiento y atacar primer palo, segundo palo y punto de penalti.',
    coachingPoints: [
      'Extremo fija al lateral rival hacia dentro para abrir el pasillo exterior.',
      'Delantero ataca primer palo arrastrando y extremo opuesto entra al segundo.',
      'Centro raso tenso atrás si el portero rival cierra área pequeña.',
    ],
    spokenIntro:
      'Ataque por banda: dos contra uno en carril exterior buscando desdoblamiento o pared y centro raso o al segundo palo. Delantero al primer palo, extremo contrario al segundo y medio a la frontal.',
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
    id: 'drill_fin_1v1',
    code: 'ATA-02',
    category: 'ATA',
    title: 'Duelo 1 vs 1 en diagonal y disparo con Akon',
    playersNeeded: '6–10 jug.',
    series: 4,
    workSec: 150,
    restSec: 45,
    material: '4 conos (2 puertas) · 6 balones en frontal',
    objective: 'Potenciar el desborde en 1 contra 1, cambio de ritmo y tiro rápido a portería con participación activa de Akon.',
    coachingPoints: [
      'Conducir atacando el pie adelantado del defensa para provocar desequilibrio.',
      'Armar pierna rápido nada más superar el cono de área.',
      'Defensor aguanta perfilado sin meter el pie a la primera finta.',
    ],
    spokenIntro:
      'Duelo uno contra uno en diagonal y disparo. El atacante sale por la puerta de conos buscando desborde y tiro rápido ante Akon. El defensor aguanta perfilado cerrando el disparo interior.',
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
    id: 'drill_ata_pared',
    code: 'ATA-03',
    category: 'ATA',
    title: 'Pared en frontal, desmarque de ruptura y tiro',
    playersNeeded: '7–10 jug.',
    series: 3,
    workSec: 210,
    restSec: 45,
    material: '4 conos de frontal · 6 balones',
    objective: 'Combinar pase vertical al delantero, descarga al primer toque y definición de cara con ambos pies.',
    coachingPoints: [
      'El pasador ataca el espacio en cuanto suelta el balón.',
      'Delantero descarga suave y gira rápido a buscar el posible rechace.',
      'Alternar perfil izquierdo y derecho en cada serie.',
    ],
    spokenIntro:
      'Circuito de pared en frontal y tiro: pase firme al delantero que descarga de cara para que el compañero dispare al primer toque. El delantero gira rápido por si hay rechace del portero.',
    layout: {
      ball: { x: 0.52, y: 0.36 },
      cones: [
        { x: 0.66, y: 0.44, color: '#f59e0b' },
        { x: 0.66, y: 0.56, color: '#f59e0b' },
      ],
      zones: [
        { x0: 0.62, y0: 0.30, x1: 0.86, y1: 0.70, color: '#f59e0b', label: 'PARED FRONTAL', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.92, y: 0.50 },
        { slot: 'MC', x: 0.52, y: 0.36 },
        { slot: 'DC', x: 0.72, y: 0.50 },
        { slot: 'EI', x: 0.46, y: 0.24 },
        { slot: 'ED', x: 0.52, y: 0.66 },
        { slot: 'DI', x: 0.40, y: 0.36 },
        { slot: 'DD', x: 0.40, y: 0.64 },
      ],
      awayTokens: [],
      vectors: [
        { type: 'line', start: { x: 0.54, y: 0.37 }, end: { x: 0.70, y: 0.49 }, color: '#facc15' },
        { type: 'line', start: { x: 0.71, y: 0.50 }, end: { x: 0.68, y: 0.36 }, color: '#38bdf8' },
        { type: 'line', start: { x: 0.70, y: 0.37 }, end: { x: 0.90, y: 0.46 }, color: '#ef4444' },
      ],
    },
  },
  {
    id: 'drill_ata_centros',
    code: 'ATA-04',
    category: 'ATA',
    title: 'Centros laterales alternos y doble remate',
    playersNeeded: '7–10 jug.',
    series: 3,
    workSec: 210,
    restSec: 45,
    material: '2 conos de banda · balones en ambos costados',
    objective: 'Coordinar el momento de la carrera al área con el golpeo del centrador y rematar al primer toque.',
    coachingPoints: [
      'No entrar al área demasiado pronto: arrancar cuando el centrador levanta la cabeza.',
      'Cruzar carreras: uno ataca primer palo y el otro segundo palo.',
      'Tras el primer centro por derecha, llega segundo balón rápido por izquierda.',
    ],
    spokenIntro:
      'Circuito de centros laterales alternos y doble remate. Dos rematadores cruzan carreras al primer y segundo palo; primero centro por derecha y en cinco segundos segundo centro por izquierda.',
    layout: {
      ball: { x: 0.78, y: 0.88 },
      cones: [
        { x: 0.74, y: 0.12, color: '#f59e0b' },
        { x: 0.74, y: 0.88, color: '#f59e0b' },
      ],
      zones: [
        { x0: 0.76, y0: 0.28, x1: 0.92, y1: 0.72, color: '#f59e0b', label: 'DOBLE REMATE', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.93, y: 0.50 },
        { slot: 'ED', x: 0.78, y: 0.88 },
        { slot: 'EI', x: 0.78, y: 0.12 },
        { slot: 'DC', x: 0.64, y: 0.44 },
        { slot: 'MC', x: 0.64, y: 0.58 },
        { slot: 'DD', x: 0.54, y: 0.86 },
        { slot: 'DI', x: 0.54, y: 0.14 },
      ],
      awayTokens: [],
      vectors: [
        { type: 'curve', start: { x: 0.79, y: 0.86 }, control: { x: 0.86, y: 0.68 }, end: { x: 0.84, y: 0.44 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.66, y: 0.44 }, end: { x: 0.84, y: 0.56 }, color: '#22c55e' },
        { type: 'dashed', start: { x: 0.66, y: 0.58 }, end: { x: 0.84, y: 0.42 }, color: '#38bdf8' },
      ],
    },
  },

  // ======================== TRANSICIONES Y PRESIÓN (12–15 min) ========================
  {
    id: 'drill_ole_3v2',
    code: 'TRA-01',
    category: 'TRA',
    title: 'Oleadas rápidas 3 vs 2 + repliegue tras tiro',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 240,
    restSec: 60,
    material: '2 conos de salida · balones en medio campo · petos',
    objective: 'Resolver ataques en superioridad en menos de 8 segundos y cambiar el chip al instante para defender la oleada contraria.',
    coachingPoints: [
      'Quien conduce fija al central rival antes de soltar el pase.',
      'Los dos acompañantes abren carriles distintos sin cruzarse.',
      'Nada más salir el tiro, esprint atrás para cerrar pasillo central.',
    ],
    spokenIntro:
      'Transiciones en oleadas tres contra dos. El equipo atacante debe finalizar en menos de ocho segundos fijando al central y abriendo bandas. En cuanto termina el tiro, repliegue inmediato para defender la siguiente oleada.',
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
    id: 'drill_pre_5s',
    code: 'TRA-02',
    category: 'TRA',
    title: 'Presión tras pérdida 5 segundos en campo rival',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 240,
    restSec: 60,
    material: '2 conos de zona 3/4 · petos · 4 balones',
    objective: 'Reaccionar inmediatamente al perder el balón cerrando líneas de pase en 5 segundos para robar cerca de portería rival.',
    coachingPoints: [
      'El más cercano al balón frena la salida; los dos siguientes tapan pase interior.',
      'Robo y gol en menos de 5 segundos vale doble.',
      'Si nos superan, repliegue veloz al bloque medio sin perseguir en fila.',
    ],
    spokenIntro:
      'Presión tras pérdida de cinco segundos en campo rival. Al perder el balón, el más cercano aprieta al poseedor y los compañeros cierran pases interiores. Robo y gol en cinco segundos vale doble.',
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
    id: 'drill_tra_partido',
    code: 'TRA-03',
    category: 'TRA',
    title: 'Partido condicionado 5 vs 5 (cierre de sesión)',
    playersNeeded: '10 jug.',
    series: 3,
    workSec: 240,
    restSec: 60,
    material: '5 petos · porterías F7 · 4 balones en banda',
    objective: 'Transferir lo trabajado en la sesión a juego real de alta intensidad con regla de premio (gol tras pase de banda o robo vale doble).',
    coachingPoints: [
      'Todos los jugadores tocan campo en 2 equipos equilibrados.',
      'Gol tras centro lateral o recuperación en campo rival vale 2 puntos.',
      'En los últimos 2 minutos juego totalmente libre para disfrutar.',
    ],
    spokenIntro:
      'Partido condicionado cinco contra cinco para cerrar el entrenamiento. Aplicamos todo lo trabajado hoy: gol tras jugada de banda o tras robo en campo rival vale doble.',
    layout: {
      ball: { x: 0.50, y: 0.50 },
      cones: [
        { x: 0.50, y: 0.08, color: '#f97316' },
        { x: 0.50, y: 0.92, color: '#f97316' },
      ],
      zones: [
        { x0: 0.06, y0: 0.06, x1: 0.94, y1: 0.94, color: '#22c55e', label: 'PARTIDO 5v5', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.08, y: 0.50 },
        { slot: 'DI', x: 0.28, y: 0.26 },
        { slot: 'DD', x: 0.28, y: 0.74 },
        { slot: 'MC', x: 0.44, y: 0.50 },
        { slot: 'DC', x: 0.58, y: 0.50 },
      ],
      awayTokens: [
        { number: 1, x: 0.92, y: 0.50 },
        { number: 2, x: 0.72, y: 0.26 },
        { number: 3, x: 0.72, y: 0.74 },
        { number: 8, x: 0.58, y: 0.36 },
        { number: 9, x: 0.46, y: 0.64 },
      ],
      vectors: [
        { type: 'dashed', start: { x: 0.45, y: 0.50 }, end: { x: 0.62, y: 0.76 }, color: '#facc15' },
      ],
    },
  },

  // ======================== BALÓN PARADO (12–15 min) ========================
  {
    id: 'drill_abp_cor',
    code: 'ABP-01',
    category: 'ABP',
    title: 'Ensayo de córner ofensivo + vigilancia defensiva',
    playersNeeded: '7–10 jug.',
    series: 3,
    workSec: 210,
    restSec: 45,
    material: '2 conos de referencia en palos · balones en esquina',
    objective: 'Mecanizar señales de córner (1.er palo, 2.º palo y raso frontal) manteniendo siempre 2 jugadores en vigilancia.',
    coachingPoints: [
      'Lanzador levanta el brazo cuando todos están colocados; sincronizar carrera.',
      'Dos cierres atrás vigilando el despeje y al punta rival.',
      'Alternar 3 lanzamientos por derecha y 3 por izquierda.',
    ],
    spokenIntro:
      'Ensayo de balón parado: córner ofensivo con remate al primer palo, arrastre al segundo y rechace en la frontal. Dos jugadores quedan en vigilancia atrás para cortar la contra.',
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
  {
    id: 'drill_abp_falta',
    code: 'ABP-02',
    category: 'ABP',
    title: 'Falta lateral con bloqueo y ataque al 2.º palo',
    playersNeeded: '7–10 jug.',
    series: 3,
    workSec: 210,
    restSec: 45,
    material: '2 conos de barrera · balones en 3/4',
    objective: 'Sincronizar carrera desde fuera del fuera de juego en faltas laterales buscando segundo palo y rechace frontal.',
    coachingPoints: [
      'Arrancar todos a la vez cuando el lanzador inicia los dos últimos pasos.',
      'Un jugador fija al primer palo y el rematador entra libre por detrás.',
      'No caer en fuera de juego ni descuidar la vigilancia atrás.',
    ],
    spokenIntro:
      'Ensayo de falta lateral: lanzador en banda izquierda, arrastre al primer palo y entrada fuerte al segundo palo con un compañero atento al rechace en la frontal.',
    layout: {
      ball: { x: 0.72, y: 0.14 },
      cones: [
        { x: 0.78, y: 0.28, color: '#a855f7' },
        { x: 0.80, y: 0.32, color: '#a855f7' },
      ],
      zones: [
        { x0: 0.80, y0: 0.46, x1: 0.92, y1: 0.72, color: '#a855f7', label: '2.º PALO', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.16, y: 0.50 },
        { slot: 'DI', x: 0.52, y: 0.36 },
        { slot: 'DD', x: 0.52, y: 0.66 },
        { slot: 'EI', x: 0.71, y: 0.14 },
        { slot: 'DC', x: 0.76, y: 0.46 },
        { slot: 'ED', x: 0.76, y: 0.64 },
        { slot: 'MC', x: 0.66, y: 0.52 },
      ],
      awayTokens: [
        { number: 1, x: 0.94, y: 0.50 },
        { number: 4, x: 0.82, y: 0.46 },
        { number: 5, x: 0.82, y: 0.58 },
      ],
      vectors: [
        { type: 'curve', start: { x: 0.72, y: 0.16 }, control: { x: 0.82, y: 0.36 }, end: { x: 0.86, y: 0.62 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.76, y: 0.64 }, end: { x: 0.87, y: 0.62 }, color: '#22c55e' },
      ],
    },
  },
  {
    id: 'drill_abp_saque',
    code: 'ABP-03',
    category: 'ABP',
    title: 'Saque de banda rápido: pared y cambio de lado',
    playersNeeded: '7–10 jug.',
    series: 3,
    workSec: 180,
    restSec: 45,
    material: '2 conos en línea de banda · 4 balones',
    objective: 'Convertir cada saque de banda en ventaja táctica con dos opciones automáticas: pie-pared o ruptura al espacio.',
    coachingPoints: [
      'Sacar en menos de 4 segundos antes de que se organice el rival.',
      'Dos compañeros hacen doble movimiento contrario (uno viene, otro rompe).',
      'Quien saca entra al campo pidiendo devolución al pie.',
    ],
    spokenIntro:
      'Ensayo de saque de banda rápido: un compañero viene al apoyo corto mientras el extremo rompe al espacio. Sacamos rápido en menos de cuatro segundos para sorprender al rival.',
    layout: {
      ball: { x: 0.54, y: 0.96 },
      cones: [
        { x: 0.44, y: 0.95, color: '#a855f7' },
        { x: 0.66, y: 0.95, color: '#a855f7' },
      ],
      zones: [
        { x0: 0.48, y0: 0.68, x1: 0.80, y1: 0.96, color: '#a855f7', label: 'SAQUE BANDA', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.14, y: 0.50 },
        { slot: 'DD', x: 0.54, y: 0.94 },
        { slot: 'ED', x: 0.64, y: 0.78 },
        { slot: 'MC', x: 0.52, y: 0.64 },
        { slot: 'DC', x: 0.72, y: 0.58 },
        { slot: 'DI', x: 0.36, y: 0.36 },
        { slot: 'EI', x: 0.56, y: 0.24 },
      ],
      awayTokens: [
        { number: 3, x: 0.60, y: 0.82 },
        { number: 6, x: 0.54, y: 0.72 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.54, y: 0.94 }, end: { x: 0.64, y: 0.78 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.64, y: 0.78 }, end: { x: 0.76, y: 0.86 }, color: '#22c55e' },
        { type: 'line', start: { x: 0.64, y: 0.78 }, end: { x: 0.54, y: 0.66 }, color: '#38bdf8' },
      ],
    },
  },

  // ======================== TRANSICIÓN 5 MIN (AGUA + FUERZA / HABILIDAD / VELOCIDAD) ========================
  {
    id: 'trs_vel_reaccion',
    code: '5M-VEL-01',
    category: 'TRS',
    isTransition: true,
    transitionFocus: 'Velocidad sin balón + Agua',
    title: '5 min Agua + Velocidad de reacción (colores)',
    playersNeeded: 'Todos (sin montaje)',
    series: 2,
    workSec: 120,
    restSec: 60,
    material: '4 conos de colores (1 min agua + 4 min reto)',
    objective: 'Beber agua y activar velocidad de reacción sin balón mientras el cuerpo técnico monta el siguiente ejercicio.',
    coachingPoints: [
      '1 minuto de agua tranquilo y rápido a la zona de salida.',
      'Al gritar un color o palmada: salida explosiva de 5 metros y vuelta suave.',
      'Variar posición inicial: de pie, de espaldas o en sentadilla baja.',
    ],
    spokenIntro:
      'Transición de cinco minutos: primero un trago de agua y luego velocidad de reacción sin balón. Al oír el color o la palmada, esprint corto de cinco metros mientras montamos el siguiente ejercicio.',
    layout: {
      ball: { x: 0.50, y: 0.50 },
      cones: [
        { x: 0.36, y: 0.24, color: '#22c55e' },
        { x: 0.36, y: 0.76, color: '#38bdf8' },
        { x: 0.64, y: 0.24, color: '#facc15' },
        { x: 0.64, y: 0.76, color: '#ef4444' },
      ],
      zones: [
        { x0: 0.34, y0: 0.20, x1: 0.66, y1: 0.80, color: '#14b8a6', label: '5m AGUA + VELOCIDAD', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.46, y: 0.40 },
        { slot: 'DI', x: 0.46, y: 0.50 },
        { slot: 'DD', x: 0.46, y: 0.60 },
        { slot: 'MC', x: 0.54, y: 0.40 },
        { slot: 'EI', x: 0.54, y: 0.50 },
        { slot: 'ED', x: 0.54, y: 0.60 },
      ],
      awayTokens: [],
      vectors: [
        { type: 'dashed', start: { x: 0.46, y: 0.40 }, end: { x: 0.38, y: 0.26 }, color: '#22c55e' },
        { type: 'dashed', start: { x: 0.54, y: 0.60 }, end: { x: 0.62, y: 0.74 }, color: '#ef4444' },
      ],
    },
  },
  {
    id: 'trs_hab_malabares',
    code: '5M-HAB-01',
    category: 'TRS',
    isTransition: true,
    transitionFocus: 'Habilidad con balón + Agua',
    title: '5 min Agua + Reto de toques y pisadas',
    playersNeeded: 'Todos (1 balón c/u)',
    series: 2,
    workSec: 120,
    restSec: 60,
    material: 'Balones libres (cero conos)',
    objective: 'Hidratación rápida + 4 minutos de habilidad individual (pisadas, bicicletas, toques alternos) mientras se coloca el siguiente ejercicio.',
    coachingPoints: [
      'Reto 1: pisadas rápidas sobre el balón 20 segundos sin mirar abajo.',
      'Reto 2: récord personal de toques usando ambas piernas.',
      'Ritmo alegre para recuperar el aliento sin enfriarse.',
    ],
    spokenIntro:
      'Transición de cinco minutos: agua y reto de habilidad con balón. Pisadas rápidas, bicicleta y récord de toques con ambas piernas mientras preparamos el siguiente ejercicio.',
    layout: {
      ball: { x: 0.50, y: 0.50 },
      cones: [],
      zones: [
        { x0: 0.30, y0: 0.22, x1: 0.70, y1: 0.78, color: '#14b8a6', label: '5m AGUA + HABILIDAD', shape: 'ellipse' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.38, y: 0.34 },
        { slot: 'DI', x: 0.38, y: 0.66 },
        { slot: 'MC', x: 0.50, y: 0.50 },
        { slot: 'EI', x: 0.62, y: 0.34 },
        { slot: 'ED', x: 0.62, y: 0.66 },
        { slot: 'DC', x: 0.50, y: 0.28 },
        { slot: 'DD', x: 0.50, y: 0.72 },
      ],
      awayTokens: [],
      vectors: [],
    },
  },
  {
    id: 'trs_fue_equilibrio',
    code: '5M-FUE-01',
    category: 'TRS',
    isTransition: true,
    transitionFocus: 'Fuerza lúdica y equilibrio + Agua',
    title: '5 min Agua + Fuerza lúdica (core y saltos)',
    playersNeeded: 'Todos (en parejas)',
    series: 2,
    workSec: 120,
    restSec: 60,
    material: 'Ninguno (solo espacio libre y botellas)',
    objective: 'Trabajar fuerza propia de la edad (core, estabilidad a 1 pie, saltos controlados) de forma divertida mientras beben agua.',
    coachingPoints: [
      'En plancha frente a frente: pasarse el balón con la mano sin mover la cadera.',
      'Saltos laterales a 1 pie manteniendo el equilibrio 2 segundos al caer.',
      'Cero cargas pesadas: control corporal y diversión.',
    ],
    spokenIntro:
      'Transición de cinco minutos: agua y fuerza lúdica en parejas. Plancha frente a frente pasándose el balón con la mano y saltos de equilibrio a un pie mientras montamos la siguiente dinámica.',
    layout: {
      ball: { x: 0.50, y: 0.44 },
      cones: [],
      zones: [
        { x0: 0.32, y0: 0.24, x1: 0.68, y1: 0.76, color: '#14b8a6', label: '5m AGUA + FUERZA', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'DI', x: 0.42, y: 0.32 },
        { slot: 'DD', x: 0.42, y: 0.46 },
        { slot: 'MC', x: 0.58, y: 0.32 },
        { slot: 'DC', x: 0.58, y: 0.46 },
        { slot: 'EI', x: 0.42, y: 0.64 },
        { slot: 'ED', x: 0.58, y: 0.64 },
      ],
      awayTokens: [],
      vectors: [
        { type: 'dashed', start: { x: 0.42, y: 0.34 }, end: { x: 0.42, y: 0.44 }, color: '#14b8a6' },
        { type: 'dashed', start: { x: 0.58, y: 0.34 }, end: { x: 0.58, y: 0.44 }, color: '#14b8a6' },
      ],
    },
  },
  {
    id: 'trs_vel_zigzag',
    code: '5M-VEL-02',
    category: 'TRS',
    isTransition: true,
    transitionFocus: 'Agilidad y frenada + Agua',
    title: '5 min Agua + Slalom corto de agilidad',
    playersNeeded: 'Todos (2 filas)',
    series: 2,
    workSec: 120,
    restSec: 60,
    material: '4 conos en línea (con o sin balón)',
    objective: 'Activar apoyos cortos, frenadas y cambios de dirección rápidos en 4 minutos tras hidratarse.',
    coachingPoints: [
      'Pasos cortitos y centro de gravedad bajo alrededor de cada cono.',
      'Primera ronda sin balón, segunda ronda conduciendo pegado al pie.',
      'Vuelta al trote suave para recuperar.',
    ],
    spokenIntro:
      'Transición de cinco minutos: agua y slalom corto de agilidad en dos filas. Pasos cortitos y frenada limpia en los conos, primero sin balón y luego con conducción pegada al pie.',
    layout: {
      ball: { x: 0.36, y: 0.34 },
      cones: [
        { x: 0.38, y: 0.34, color: '#14b8a6' },
        { x: 0.48, y: 0.34, color: '#14b8a6' },
        { x: 0.58, y: 0.34, color: '#14b8a6' },
        { x: 0.38, y: 0.66, color: '#38bdf8' },
        { x: 0.48, y: 0.66, color: '#38bdf8' },
        { x: 0.58, y: 0.66, color: '#38bdf8' },
      ],
      zones: [
        { x0: 0.32, y0: 0.22, x1: 0.68, y1: 0.78, color: '#14b8a6', label: '5m SLALOM AGILIDAD', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'EI', x: 0.32, y: 0.34 },
        { slot: 'DC', x: 0.26, y: 0.34 },
        { slot: 'ED', x: 0.32, y: 0.66 },
        { slot: 'MC', x: 0.26, y: 0.66 },
      ],
      awayTokens: [],
      vectors: [
        { type: 'curve', start: { x: 0.34, y: 0.34 }, control: { x: 0.48, y: 0.24 }, end: { x: 0.62, y: 0.34 }, color: '#14b8a6' },
        { type: 'curve', start: { x: 0.34, y: 0.66 }, control: { x: 0.48, y: 0.76 }, end: { x: 0.62, y: 0.66 }, color: '#38bdf8' },
      ],
    },
  },
  {
    id: 'trs_hab_pared',
    code: '5M-HAB-02',
    category: 'TRS',
    isTransition: true,
    transitionFocus: 'Habilidad pase 2 piernas + Agua',
    title: '5 min Agua + Pases rápidos en parejas (2 pies)',
    playersNeeded: 'Todos (en parejas)',
    series: 2,
    workSec: 120,
    restSec: 60,
    material: '1 balón por pareja',
    objective: 'Sumar muchos contactos con pierna hábil y pierna menos hábil en 4 minutos sin necesidad de montaje.',
    coachingPoints: [
      'Minuto 1: control con derecha y pase con izquierda (y al revés).',
      'Minuto 2: pases rasos a 1 toque manteniendo el balón en movimiento.',
      'Mantenerse siempre de puntillas antes de recibir.',
    ],
    spokenIntro:
      'Transición de cinco minutos: agua y pases rápidos en parejas con las dos piernas. Primero control con un pie y pase con el otro, y en la segunda serie a un toque sin parar.',
    layout: {
      ball: { x: 0.46, y: 0.42 },
      cones: [],
      zones: [
        { x0: 0.34, y0: 0.20, x1: 0.66, y1: 0.80, color: '#14b8a6', label: '5m PASES 2 PIES', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'DI', x: 0.42, y: 0.30 },
        { slot: 'DD', x: 0.42, y: 0.70 },
        { slot: 'EI', x: 0.58, y: 0.30 },
        { slot: 'ED', x: 0.58, y: 0.70 },
        { slot: 'MC', x: 0.50, y: 0.30 },
        { slot: 'DC', x: 0.50, y: 0.70 },
      ],
      awayTokens: [],
      vectors: [
        { type: 'line', start: { x: 0.42, y: 0.34 }, end: { x: 0.42, y: 0.66 }, color: '#facc15' },
        { type: 'line', start: { x: 0.50, y: 0.66 }, end: { x: 0.50, y: 0.34 }, color: '#38bdf8' },
        { type: 'line', start: { x: 0.58, y: 0.34 }, end: { x: 0.58, y: 0.66 }, color: '#22c55e' },
      ],
    },
  },
  {
    id: 'trs_fue_duelo',
    code: '5M-FUE-02',
    category: 'TRS',
    isTransition: true,
    transitionFocus: 'Fuerza de protección + Agua',
    title: '5 min Agua + Duelo de protección de balón',
    playersNeeded: 'Todos (en parejas)',
    series: 2,
    workSec: 120,
    restSec: 60,
    material: '1 balón por pareja',
    objective: 'Ganar fuerza de tren inferior y estabilidad protegiendo el balón 10 segundos con el cuerpo sin usar los brazos de forma ilegal.',
    coachingPoints: [
      'Flexionar rodillas, bajar centro de gravedad y meter el cuerpo entre rival y balón.',
      'Rondas cortas de 10–15 segundos y cambio de rol para que sea muy explosivo.',
      'Sin empujones: puro equilibrio y pisada de balón.',
    ],
    spokenIntro:
      'Transición de cinco minutos: agua y duelo de protección de balón en parejas. Rodillas flexionadas y cuerpo entre rival y pelota para aguantar diez segundos sin perderla.',
    layout: {
      ball: { x: 0.50, y: 0.50 },
      cones: [],
      zones: [
        { x0: 0.34, y0: 0.24, x1: 0.66, y1: 0.76, color: '#14b8a6', label: '5m PROTECCIÓN', shape: 'ellipse' },
      ],
      homeSlots: [
        { slot: 'DC', x: 0.48, y: 0.38 },
        { slot: 'C',  x: 0.52, y: 0.38 },
        { slot: 'ED', x: 0.48, y: 0.62 },
        { slot: 'DI', x: 0.52, y: 0.62 },
      ],
      awayTokens: [],
      vectors: [],
    },
  },
  // ======================== PORTERO — AKON (POR, 14–16 min) ========================
  {
    id: 'drill_por_1v1',
    code: 'POR-01',
    category: 'POR',
    title: '1 vs 1 de Akon: achique, aguante y muro',
    playersNeeded: '7–10 jug.',
    series: 3,
    workSec: 300,
    restSec: 30,
    material: '4 conos · 2 petos · 6 balones · 1 portería F7',
    objective: 'Entrenar el achique valiente y la postura baja de Akon en duelos 1 vs 1 frente a llegadas por centro y diagonal.',
    coachingPoints: [
      'Akon: sal rápido cuando el balón vaya largo, frena antes de llegar y hazte grande abajo.',
      'No te tires antes de tiempo: aguanta de pie hasta que el delantero baje la cabeza.',
      'Delanteros: rotad tras cada tiro y buscad tiros rasos o regate largo, sin chocar.',
    ],
    spokenIntro:
      'Portero: duelo uno contra uno para Akon. Los delanteros salen en diagonal desde los conos hacia el área y Akon achica en dos pasos, aguanta bajo sin venderse antes y suma punto por cada parada.',
    layout: {
      ball: { x: 0.40, y: 0.32 },
      cones: [
        { x: 0.42, y: 0.24, color: '#06b6d4' },
        { x: 0.42, y: 0.76, color: '#06b6d4' },
        { x: 0.26, y: 0.36, color: '#facc15' },
        { x: 0.26, y: 0.64, color: '#facc15' },
      ],
      zones: [
        { x0: 0.04, y0: 0.24, x1: 0.24, y1: 0.76, color: '#06b6d4', label: 'ZONA ACHIQUE AKON', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.10, y: 0.50 },
        { slot: 'EI', x: 0.44, y: 0.24 },
        { slot: 'ED', x: 0.44, y: 0.76 },
        { slot: 'DC', x: 0.48, y: 0.50 },
        { slot: 'DI', x: 0.34, y: 0.16 },
        { slot: 'DD', x: 0.34, y: 0.84 },
        { slot: 'C',  x: 0.54, y: 0.50 },
      ],
      awayTokens: [
        { number: 9, x: 0.36, y: 0.32 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.36, y: 0.32 }, end: { x: 0.20, y: 0.44 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.10, y: 0.50 }, end: { x: 0.18, y: 0.46 }, color: '#06b6d4' },
      ],
    },
  },
  {
    id: 'drill_por_blocajes',
    code: 'POR-02',
    category: 'POR',
    title: 'Blocajes, estiradas rasas y balón dormido',
    playersNeeded: '6–10 jug.',
    series: 3,
    workSec: 270,
    restSec: 45,
    material: '4 conos · 6 balones · 1 portería F7',
    objective: 'Mejorar la seguridad de manos de Akon en tiros frontales y estiradas rasas a los palos sin regalar rechaces al centro.',
    coachingPoints: [
      'Manos detrás del balón y cuerpo acompañando para dormirlo sin que rebote.',
      'Si el tiro va raso al palo, paso lateral rápido y estirada hacia delante, nunca hacia atrás.',
      'Si no puedes blocar, desvía siempre hacia la banda, nunca al punto de penalti.',
    ],
    spokenIntro:
      'Portero: blocajes y estiradas rasas. Cada ronda tiene un disparo frontal para blocar limpio y un segundo balón rápido y raso a uno de los palos. Si desvías, siempre hacia fuera.',
    layout: {
      ball: { x: 0.30, y: 0.50 },
      cones: [
        { x: 0.32, y: 0.30, color: '#06b6d4' },
        { x: 0.32, y: 0.50, color: '#facc15' },
        { x: 0.32, y: 0.70, color: '#06b6d4' },
        { x: 0.16, y: 0.50, color: '#22c55e' },
      ],
      zones: [
        { x0: 0.04, y0: 0.26, x1: 0.20, y1: 0.74, color: '#06b6d4', label: 'BLOCAJE + ESTIRADA', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.08, y: 0.50 },
        { slot: 'DC', x: 0.34, y: 0.50 },
        { slot: 'EI', x: 0.34, y: 0.28 },
        { slot: 'ED', x: 0.34, y: 0.72 },
        { slot: 'DI', x: 0.18, y: 0.14 },
        { slot: 'DD', x: 0.18, y: 0.86 },
        { slot: 'C',  x: 0.44, y: 0.50 },
      ],
      awayTokens: [],
      vectors: [
        { type: 'line', start: { x: 0.32, y: 0.50 }, end: { x: 0.10, y: 0.50 }, color: '#facc15' },
        { type: 'line', start: { x: 0.32, y: 0.70 }, end: { x: 0.09, y: 0.62 }, color: '#38bdf8' },
      ],
    },
  },
  {
    id: 'drill_por_pies',
    code: 'POR-03',
    category: 'POR',
    title: 'Akon líbero: juego con pies y primer pase limpio',
    playersNeeded: '8–10 jug.',
    series: 4,
    workSec: 180,
    restSec: 60,
    material: '6 conos · 3 petos · 4 balones · 1 portería F7',
    objective: 'Integrar a Akon como un jugador de campo más en el inicio para superar la presión alta con control orientado y pase tenso.',
    coachingPoints: [
      'Akon: ofrécete siempre fuera de la sombra del delantero rival para recibir cómodo.',
      'Controla con el pie alejado ya mirando hacia el lado libre antes de pasar.',
      'Compañeros: dad dos opciones abiertas a Akon y rotad los 3 petos cada serie.',
    ],
    spokenIntro:
      'Portero con los pies: juego de salida cuatro más Akon contra tres rivales que aprietan arriba. Cada vez que Akon controla orientado y encuentra al compañero libre en dos toques, sumamos punto extra.',
    layout: {
      ball: { x: 0.11, y: 0.50 },
      cones: [
        { x: 0.54, y: 0.14, color: '#22c55e' },
        { x: 0.54, y: 0.32, color: '#22c55e' },
        { x: 0.54, y: 0.68, color: '#22c55e' },
        { x: 0.54, y: 0.86, color: '#22c55e' },
        { x: 0.54, y: 0.44, color: '#06b6d4' },
        { x: 0.54, y: 0.56, color: '#06b6d4' },
      ],
      zones: [
        { x0: 0.05, y0: 0.12, x1: 0.54, y1: 0.88, color: '#06b6d4', label: 'SALIDA CON AKON', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.10, y: 0.50 },
        { slot: 'DI', x: 0.24, y: 0.18 },
        { slot: 'C',  x: 0.28, y: 0.50 },
        { slot: 'DD', x: 0.24, y: 0.82 },
        { slot: 'EI', x: 0.46, y: 0.20 },
        { slot: 'ED', x: 0.46, y: 0.80 },
        { slot: 'DC', x: 0.58, y: 0.50 },
      ],
      awayTokens: [
        { number: 9, x: 0.28, y: 0.42 },
        { number: 7, x: 0.36, y: 0.22 },
        { number: 11, x: 0.36, y: 0.78 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.23, y: 0.20 }, end: { x: 0.12, y: 0.48 }, color: '#facc15' },
        { type: 'line', start: { x: 0.12, y: 0.52 }, end: { x: 0.23, y: 0.80 }, color: '#22c55e' },
      ],
    },
  },
  {
    id: 'drill_por_aereo',
    code: 'POR-04',
    category: 'POR',
    title: 'Salidas por alto, puños seguros y voz «¡MÍA!»',
    playersNeeded: '7–10 jug.',
    series: 3,
    workSec: 240,
    restSec: 60,
    material: '4 conos · 3 petos · 5 balones · 1 portería F7',
    objective: 'Dar confianza a Akon en balones bombeados al área pequeña, mandando a su defensa con voz clara antes de atacar el balón arriba.',
    coachingPoints: [
      'Grita «¡MÍA!» fuerte y pronto si sales, o «¡VUESTRA!» si prefieres quedarte bajo palos.',
      'Salta en el punto más alto subiendo una rodilla para protegerte y bloca arriba.',
      'Si el balón viene muy tocado o con tráfico, despeje limpio con dos puños hacia banda.',
    ],
    spokenIntro:
      'Portero por alto: centros suaves desde los laterales hacia el área pequeña con dos defensas y dos atacantes. Akon decide rápido: grita mía para blocar arriba o vuestra para que despeje la defensa.',
    layout: {
      ball: { x: 0.28, y: 0.86 },
      cones: [
        { x: 0.28, y: 0.14, color: '#06b6d4' },
        { x: 0.28, y: 0.86, color: '#06b6d4' },
        { x: 0.18, y: 0.30, color: '#facc15' },
        { x: 0.18, y: 0.70, color: '#facc15' },
      ],
      zones: [
        { x0: 0.04, y0: 0.26, x1: 0.20, y1: 0.74, color: '#06b6d4', label: 'DOMINIO AÉREO AKON', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.09, y: 0.50 },
        { slot: 'C',  x: 0.16, y: 0.44 },
        { slot: 'DI', x: 0.17, y: 0.60 },
        { slot: 'ED', x: 0.28, y: 0.86 },
        { slot: 'EI', x: 0.28, y: 0.14 },
        { slot: 'DD', x: 0.34, y: 0.50 },
        { slot: 'DC', x: 0.40, y: 0.50 },
      ],
      awayTokens: [
        { number: 9, x: 0.19, y: 0.42 },
        { number: 11, x: 0.20, y: 0.62 },
      ],
      vectors: [
        { type: 'curve', start: { x: 0.28, y: 0.84 }, control: { x: 0.20, y: 0.70 }, end: { x: 0.14, y: 0.52 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.09, y: 0.50 }, end: { x: 0.14, y: 0.52 }, color: '#06b6d4' },
      ],
    },
  },
  {
    id: 'drill_por_colocacion',
    code: 'POR-05',
    category: 'POR',
    title: 'Colocación en arco y basculación con tiros rápidos',
    playersNeeded: '7–10 jug.',
    series: 4,
    workSec: 180,
    restSec: 45,
    material: '5 conos · 6 balones · 1 portería F7',
    objective: 'Automatizar el posicionamiento de Akon en el arco de portería siguiendo el balón de lado a lado antes de cada remate.',
    coachingPoints: [
      'Da dos pasos adelantados en arco: si te pegas a la línea, la portería se hace enorme.',
      'En el instante del golpeo, frena los pies en posición equilibrada sobre puntas.',
      'El pasador cambia el balón rápido entre izquierda, centro y derecha para entrenar lectura.',
    ],
    spokenIntro:
      'Colocación de portero: tres estaciones de tiro en arco frente al área. El balón viaja rápido entre izquierda, centro y derecha y Akon corrige su posición paso a paso antes de cada disparo.',
    layout: {
      ball: { x: 0.34, y: 0.24 },
      cones: [
        { x: 0.14, y: 0.36, color: '#06b6d4' },
        { x: 0.16, y: 0.50, color: '#06b6d4' },
        { x: 0.14, y: 0.64, color: '#06b6d4' },
        { x: 0.34, y: 0.24, color: '#f97316' },
        { x: 0.34, y: 0.76, color: '#f97316' },
      ],
      zones: [
        { x0: 0.06, y0: 0.30, x1: 0.18, y1: 0.70, color: '#06b6d4', label: 'ARCO DE BISECTRIZ', shape: 'ellipse' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.12, y: 0.42 },
        { slot: 'EI', x: 0.34, y: 0.24 },
        { slot: 'DC', x: 0.38, y: 0.50 },
        { slot: 'ED', x: 0.34, y: 0.76 },
        { slot: 'C',  x: 0.46, y: 0.36 },
        { slot: 'DI', x: 0.46, y: 0.64 },
        { slot: 'DD', x: 0.20, y: 0.86 },
      ],
      awayTokens: [],
      vectors: [
        { type: 'line', start: { x: 0.34, y: 0.26 }, end: { x: 0.37, y: 0.48 }, color: '#facc15' },
        { type: 'line', start: { x: 0.37, y: 0.52 }, end: { x: 0.34, y: 0.74 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.12, y: 0.42 }, end: { x: 0.12, y: 0.58 }, color: '#06b6d4' },
      ],
    },
  },

  // ======================== DEFENSA (DEF, 14–16 min) ========================
  {
    id: 'drill_def_1v1',
    code: 'DEF-01',
    category: 'DEF',
    title: 'Duelo 1 vs 1 defensivo: perfilar, temporizar y robar',
    playersNeeded: '8–10 jug.',
    series: 4,
    workSec: 180,
    restSec: 60,
    material: '8 conos · 4 petos · 4 balones',
    objective: 'Enseñar a defender el 1 vs 1 de pie, con perfil lateral, empujando al atacante hacia fuera sin tirarse al suelo.',
    coachingPoints: [
      'Rodillas flexionadas y cuerpo de lado: invítale a ir hacia la banda, nunca al centro.',
      'Mira el balón, no las fintas; mete el pie solo cuando el rival se lo eche largo.',
      'Dos carriles a la vez: si robas y pasas por tu miniportería, sumas 2 puntos.',
    ],
    spokenIntro:
      'Defensa uno contra uno en dos carriles paralelos para que nadie espere. El defensa aguanta de pie, se perfila cerrando el centro y si roba y saca por su puerta de conos gana dos puntos.',
    layout: {
      ball: { x: 0.58, y: 0.26 },
      cones: [
        { x: 0.34, y: 0.14, color: '#ef4444' },
        { x: 0.34, y: 0.40, color: '#ef4444' },
        { x: 0.62, y: 0.14, color: '#ef4444' },
        { x: 0.62, y: 0.40, color: '#ef4444' },
        { x: 0.34, y: 0.60, color: '#38bdf8' },
        { x: 0.34, y: 0.86, color: '#38bdf8' },
        { x: 0.62, y: 0.60, color: '#38bdf8' },
        { x: 0.62, y: 0.86, color: '#38bdf8' },
      ],
      zones: [
        { x0: 0.34, y0: 0.14, x1: 0.62, y1: 0.40, color: '#ef4444', label: 'CARRIL 1v1 IZQ', shape: 'rect' },
        { x0: 0.34, y0: 0.60, x1: 0.62, y1: 0.86, color: '#38bdf8', label: 'CARRIL 1v1 DER', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'DI', x: 0.42, y: 0.28 },
        { slot: 'DD', x: 0.42, y: 0.72 },
        { slot: 'C',  x: 0.32, y: 0.28 },
        { slot: 'EI', x: 0.66, y: 0.26 },
        { slot: 'ED', x: 0.66, y: 0.74 },
        { slot: 'DC', x: 0.32, y: 0.72 },
        { slot: 'P',  x: 0.12, y: 0.50 },
      ],
      awayTokens: [
        { number: 7, x: 0.58, y: 0.26 },
        { number: 11, x: 0.58, y: 0.74 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.58, y: 0.26 }, end: { x: 0.44, y: 0.20 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.42, y: 0.28 }, end: { x: 0.38, y: 0.22 }, color: '#ef4444' },
      ],
    },
  },
  {
    id: 'drill_def_repliegue',
    code: 'DEF-02',
    category: 'DEF',
    title: 'Repliegue ordenado 3 vs 3 + portero tras pérdida',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 270,
    restSec: 45,
    material: '6 conos · 4 petos · 4 balones · 1 portería F7',
    objective: 'Reaccionar en menos de 2 segundos al perder el balón corriendo hacia nuestra área para proteger primero el pasillo central.',
    coachingPoints: [
      'Al perderla, corre rápido hacia atrás por dentro, no siguiendo al rival por fuera.',
      'El más cercano frena al del balón y los otros dos cierran líneas de pase y espalda.',
      'Akon dirige el repliegue hablando fuerte: «¡cierra dentro!» o «¡salta tú!».',
    ],
    spokenIntro:
      'Repliegue ordenado tras pérdida. Atacamos tres contra tres y al sonar el silbato de pérdida esprintamos hacia nuestra portería cerrando primero el centro mientras Akon coloca a sus defensas.',
    layout: {
      ball: { x: 0.60, y: 0.50 },
      cones: [
        { x: 0.50, y: 0.14, color: '#ef4444' },
        { x: 0.50, y: 0.86, color: '#ef4444' },
        { x: 0.26, y: 0.28, color: '#facc15' },
        { x: 0.26, y: 0.72, color: '#facc15' },
      ],
      zones: [
        { x0: 0.16, y0: 0.28, x1: 0.44, y1: 0.72, color: '#ef4444', label: 'PASILLO CENTRAL', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.09, y: 0.50 },
        { slot: 'C',  x: 0.52, y: 0.50 },
        { slot: 'DI', x: 0.56, y: 0.26 },
        { slot: 'DD', x: 0.56, y: 0.74 },
        { slot: 'EI', x: 0.68, y: 0.24 },
        { slot: 'DC', x: 0.72, y: 0.50 },
        { slot: 'ED', x: 0.68, y: 0.76 },
      ],
      awayTokens: [
        { number: 5, x: 0.58, y: 0.50 },
        { number: 7, x: 0.48, y: 0.20 },
        { number: 11, x: 0.48, y: 0.80 },
      ],
      vectors: [
        { type: 'dashed', start: { x: 0.52, y: 0.50 }, end: { x: 0.28, y: 0.50 }, color: '#ef4444' },
        { type: 'dashed', start: { x: 0.56, y: 0.26 }, end: { x: 0.30, y: 0.36 }, color: '#ef4444' },
        { type: 'line', start: { x: 0.58, y: 0.50 }, end: { x: 0.40, y: 0.24 }, color: '#facc15' },
      ],
    },
  },
  {
    id: 'drill_def_bloque',
    code: 'DEF-03',
    category: 'DEF',
    title: 'Bloque bajo compacto, coberturas y ayudas',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 300,
    restSec: 30,
    material: '6 conos · 4 petos · 4 balones · 1 portería F7',
    objective: 'Defender juntos en bloque bajo como un acordeón, cerrando pases interiores y haciendo cobertura constante al compañero que salta.',
    coachingPoints: [
      'Nos movemos todos a la vez hacia donde va el balón: si uno sale, el de al lado le guarda la espalda.',
      'Mantén las distancias cortas (5–7 metros) para que no nos metan pases por dentro.',
      'Si aguantamos 20 segundos sin que tiren o robamos y salimos a conos, cambia el rol.',
    ],
    spokenIntro:
      'Defensa en bloque bajo con coberturas. Cuatro defensas y Akon protegen el área ante cuatro atacantes. Nos movemos todos juntos como un acordeón cerrando pases por dentro; el que no salta, hace cobertura.',
    layout: {
      ball: { x: 0.44, y: 0.28 },
      cones: [
        { x: 0.48, y: 0.14, color: '#ef4444' },
        { x: 0.48, y: 0.86, color: '#ef4444' },
        { x: 0.56, y: 0.24, color: '#22c55e' },
        { x: 0.56, y: 0.40, color: '#22c55e' },
        { x: 0.56, y: 0.60, color: '#22c55e' },
        { x: 0.56, y: 0.76, color: '#22c55e' },
      ],
      zones: [
        { x0: 0.12, y0: 0.18, x1: 0.36, y1: 0.82, color: '#ef4444', label: 'BLOQUE COMPACTO', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.08, y: 0.50 },
        { slot: 'DI', x: 0.26, y: 0.26 },
        { slot: 'C',  x: 0.20, y: 0.44 },
        { slot: 'DD', x: 0.22, y: 0.64 },
        { slot: 'EI', x: 0.34, y: 0.38 },
        { slot: 'DC', x: 0.52, y: 0.50 },
        { slot: 'ED', x: 0.34, y: 0.62 },
      ],
      awayTokens: [
        { number: 5, x: 0.46, y: 0.48 },
        { number: 7, x: 0.42, y: 0.22 },
        { number: 11, x: 0.42, y: 0.78 },
        { number: 9, x: 0.32, y: 0.50 },
      ],
      vectors: [
        { type: 'dashed', start: { x: 0.26, y: 0.26 }, end: { x: 0.36, y: 0.24 }, color: '#ef4444' },
        { type: 'dashed', start: { x: 0.20, y: 0.44 }, end: { x: 0.24, y: 0.34 }, color: '#38bdf8' },
      ],
    },
  },
  {
    id: 'drill_def_2v1',
    code: 'DEF-04',
    category: 'DEF',
    title: 'Defensa 2 vs 1: temporizar hasta que llegue la ayuda',
    playersNeeded: '8–10 jug.',
    series: 4,
    workSec: 180,
    restSec: 60,
    material: '6 conos · 4 petos · 4 balones · 1 portería F7',
    objective: 'Enseñar al defensa aislado en 1 vs 2 a aguantar y tapar el pase sin lanzarse, ganando 3 segundos para que llegue la ayuda.',
    coachingPoints: [
      'No te lances a lo loco: recula despacio tapando la línea de pase entre los dos atacantes.',
      'Amaga hacia el del balón para obligarle a dudar y ganar tiempo para tu compañero.',
      'El compañero que entra de ayuda esprinta por dentro y avisa: «¡ya estoy, aprieta!».',
    ],
    spokenIntro:
      'Defensa dos contra uno con ayuda retardada. Un defensa temporiza tapando el pase mientras un compañero sale desde el cono lateral a los dos segundos para convertir la jugada en dos contra dos.',
    layout: {
      ball: { x: 0.56, y: 0.36 },
      cones: [
        { x: 0.56, y: 0.14, color: '#f97316' },
        { x: 0.56, y: 0.86, color: '#f97316' },
        { x: 0.44, y: 0.86, color: '#22c55e' },
        { x: 0.26, y: 0.24, color: '#ef4444' },
        { x: 0.26, y: 0.76, color: '#ef4444' },
      ],
      zones: [
        { x0: 0.20, y0: 0.24, x1: 0.54, y1: 0.76, color: '#ef4444', label: 'TEMPORIZAR 3 SEG', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.09, y: 0.50 },
        { slot: 'C',  x: 0.34, y: 0.46 },
        { slot: 'DD', x: 0.44, y: 0.84 },
        { slot: 'DI', x: 0.44, y: 0.14 },
        { slot: 'EI', x: 0.64, y: 0.30 },
        { slot: 'ED', x: 0.64, y: 0.70 },
        { slot: 'DC', x: 0.68, y: 0.50 },
      ],
      awayTokens: [
        { number: 9, x: 0.56, y: 0.36 },
        { number: 11, x: 0.54, y: 0.64 },
      ],
      vectors: [
        { type: 'dashed', start: { x: 0.34, y: 0.46 }, end: { x: 0.24, y: 0.48 }, color: '#ef4444' },
        { type: 'dashed', start: { x: 0.44, y: 0.84 }, end: { x: 0.32, y: 0.60 }, color: '#22c55e' },
      ],
    },
  },
  {
    id: 'drill_def_banda',
    code: 'DEF-05',
    category: 'DEF',
    title: 'Defensa de banda: cerrar centro y vigilar 2.º palo',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 240,
    restSec: 60,
    material: '4 conos · 4 petos · 5 balones · 1 portería F7',
    objective: 'Coordinar al lateral que tapa el centro en banda con el central y el lateral alejado protegiendo primer y segundo palo.',
    coachingPoints: [
      'Lateral de banda: llega encima antes de que levante la cabeza y tapa el centro sin hacer falta.',
      'Central: protege el primer palo viendo balón y delantero a la vez.',
      'Lateral alejado: métete hacia el segundo palo, nunca te quedes mirando lejos en la otra banda.',
    ],
    spokenIntro:
      'Defensa de banda y centros al área. El extremo ataca por fuera buscando centrar; nuestro lateral tapa el centro mientras el central cierra el primer palo y el lateral contrario vigila el segundo palo.',
    layout: {
      ball: { x: 0.30, y: 0.84 },
      cones: [
        { x: 0.42, y: 0.78, color: '#ef4444' },
        { x: 0.16, y: 0.78, color: '#ef4444' },
        { x: 0.42, y: 0.22, color: '#38bdf8' },
        { x: 0.16, y: 0.22, color: '#38bdf8' },
      ],
      zones: [
        { x0: 0.14, y0: 0.76, x1: 0.42, y1: 0.94, color: '#ef4444', label: 'TAPAR CENTRO', shape: 'rect' },
        { x0: 0.06, y0: 0.26, x1: 0.22, y1: 0.74, color: '#facc15', label: '1.º Y 2.º PALO', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.08, y: 0.56 },
        { slot: 'DI', x: 0.26, y: 0.78 },
        { slot: 'C',  x: 0.16, y: 0.58 },
        { slot: 'DD', x: 0.16, y: 0.36 },
        { slot: 'EI', x: 0.32, y: 0.48 },
        { slot: 'ED', x: 0.44, y: 0.20 },
        { slot: 'DC', x: 0.48, y: 0.50 },
      ],
      awayTokens: [
        { number: 7, x: 0.30, y: 0.84 },
        { number: 9, x: 0.20, y: 0.56 },
        { number: 11, x: 0.22, y: 0.34 },
      ],
      vectors: [
        { type: 'dashed', start: { x: 0.26, y: 0.78 }, end: { x: 0.29, y: 0.82 }, color: '#ef4444' },
        { type: 'curve', start: { x: 0.30, y: 0.84 }, control: { x: 0.22, y: 0.64 }, end: { x: 0.18, y: 0.36 }, color: '#facc15' },
      ],
    },
  },

  // ======================== SEGUNDAS JUGADAS (SEG, 14–16 min) ========================
  {
    id: 'drill_seg_rechace',
    code: 'SEG-01',
    category: 'SEG',
    title: 'Caza del rechace y tiro raso (clave vs Mirasol)',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 300,
    restSec: 30,
    material: '4 conos · 4 petos · 6 balones · 1 portería F7',
    objective: 'Reaccionar al instante tras cada disparo o parada para ganar el rechace en el área y definir siempre raso a los rincones.',
    coachingPoints: [
      'Nadie se queda parado mirando el tiro: corre al área pensando que siempre habrá rechace.',
      'En ataque, define raso y fuerte al rincón (el portero alto sufre muchísimo abajo).',
      'En defensa, el primer despeje va fuerte hacia la banda y nunca hacia el centro.',
    ],
    spokenIntro:
      'Segundas jugadas en el área, clave contra el Mirasol. Hay un disparo inicial desde la frontal y todos atacan el posible rechace: los atacantes rematan raso a los palos y los defensas despejan rápido a banda.',
    layout: {
      ball: { x: 0.68, y: 0.50 },
      cones: [
        { x: 0.68, y: 0.32, color: '#eab308' },
        { x: 0.68, y: 0.68, color: '#eab308' },
        { x: 0.80, y: 0.24, color: '#f97316' },
        { x: 0.80, y: 0.76, color: '#f97316' },
      ],
      zones: [
        { x0: 0.76, y0: 0.24, x1: 0.94, y1: 0.76, color: '#eab308', label: 'ZONA RECHACE + TIRO RASO', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.92, y: 0.50 },
        { slot: 'C',  x: 0.68, y: 0.50 },
        { slot: 'DC', x: 0.76, y: 0.44 },
        { slot: 'EI', x: 0.74, y: 0.28 },
        { slot: 'ED', x: 0.74, y: 0.72 },
        { slot: 'DI', x: 0.60, y: 0.34 },
        { slot: 'DD', x: 0.60, y: 0.66 },
      ],
      awayTokens: [
        { number: 4, x: 0.82, y: 0.42 },
        { number: 5, x: 0.82, y: 0.58 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.68, y: 0.50 }, end: { x: 0.90, y: 0.52 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.74, y: 0.28 }, end: { x: 0.85, y: 0.42 }, color: '#22c55e' },
        { type: 'dashed', start: { x: 0.74, y: 0.72 }, end: { x: 0.85, y: 0.58 }, color: '#22c55e' },
      ],
    },
  },
  {
    id: 'drill_seg_despeje',
    code: 'SEG-02',
    category: 'SEG',
    title: 'Batalla del segundo balón tras despeje largo',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 270,
    restSec: 45,
    material: '4 conos · 4 petos · 5 balones · 1 portería F7',
    objective: 'Ganar la caída del segundo balón en medio campo tras un despeje largo y lanzar un ataque vertical de 6 segundos.',
    coachingPoints: [
      'Mientras uno va al primer balón, los otros dos rodean la caída a 4 metros listos para cazar el rebote.',
      'En cuanto controles la segunda jugada, primer pase adelante antes de que se recoloque el rival.',
      'Si el equipo que gana el segundo balón tira antes de 6 segundos, vale doble.',
    ],
    spokenIntro:
      'Batalla del segundo balón. Lanzamos un envío largo al círculo central: uno va a la disputa y los compañeros cierran alrededor para cazar la caída y atacar la portería en seis segundos.',
    layout: {
      ball: { x: 0.50, y: 0.50 },
      cones: [
        { x: 0.36, y: 0.22, color: '#eab308' },
        { x: 0.36, y: 0.78, color: '#eab308' },
        { x: 0.64, y: 0.22, color: '#eab308' },
        { x: 0.64, y: 0.78, color: '#eab308' },
      ],
      zones: [
        { x0: 0.38, y0: 0.26, x1: 0.62, y1: 0.74, color: '#eab308', label: 'CAÍDA 2.º BALÓN', shape: 'ellipse' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.12, y: 0.50 },
        { slot: 'C',  x: 0.48, y: 0.50 },
        { slot: 'DI', x: 0.40, y: 0.34 },
        { slot: 'DD', x: 0.40, y: 0.66 },
        { slot: 'EI', x: 0.58, y: 0.30 },
        { slot: 'ED', x: 0.58, y: 0.70 },
        { slot: 'DC', x: 0.70, y: 0.50 },
      ],
      awayTokens: [
        { number: 5, x: 0.52, y: 0.50 },
        { number: 6, x: 0.56, y: 0.40 },
        { number: 8, x: 0.56, y: 0.60 },
      ],
      vectors: [
        { type: 'curve', start: { x: 0.14, y: 0.50 }, control: { x: 0.32, y: 0.42 }, end: { x: 0.50, y: 0.50 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.40, y: 0.34 }, end: { x: 0.47, y: 0.44 }, color: '#22c55e' },
        { type: 'line', start: { x: 0.50, y: 0.50 }, end: { x: 0.68, y: 0.50 }, color: '#38bdf8' },
      ],
    },
  },
  {
    id: 'drill_seg_divididos',
    code: 'SEG-03',
    category: 'SEG',
    title: 'Balones divididos en zona caliente (3 vs 3 + comodines)',
    playersNeeded: '8–10 jug.',
    series: 4,
    workSec: 180,
    restSec: 45,
    material: '8 conos · 4 petos · 5 balones',
    objective: 'Desarrollar anticipación, valentía limpia y continuidad rápida al disputar balones divididos en zona media.',
    coachingPoints: [
      'Llega antes que el rival usando el cuerpo con firmeza y sin faltas: pie duro al balón.',
      'En cuanto ganes el dividido, apoya al comodín exterior para respirar y atacar.',
      'Si pierdes el dividido, recupera posición al segundo sin protestar ni desconectar.',
    ],
    spokenIntro:
      'Balones divididos tres contra tres con dos comodines fuera. Cada vez que sale el balón, entra uno nuevo dividido en el centro: el que gana la caída controla con cuerpo firme y juega rápido.',
    layout: {
      ball: { x: 0.50, y: 0.50 },
      cones: [
        { x: 0.28, y: 0.20, color: '#eab308' },
        { x: 0.28, y: 0.80, color: '#eab308' },
        { x: 0.72, y: 0.20, color: '#eab308' },
        { x: 0.72, y: 0.80, color: '#eab308' },
        { x: 0.28, y: 0.42, color: '#22c55e' },
        { x: 0.28, y: 0.58, color: '#22c55e' },
        { x: 0.72, y: 0.42, color: '#38bdf8' },
        { x: 0.72, y: 0.58, color: '#38bdf8' },
      ],
      zones: [
        { x0: 0.28, y0: 0.20, x1: 0.72, y1: 0.80, color: '#eab308', label: 'ZONA DIVIDIDOS 3v3+2', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'C',  x: 0.46, y: 0.50 },
        { slot: 'DI', x: 0.40, y: 0.34 },
        { slot: 'DD', x: 0.40, y: 0.66 },
        { slot: 'EI', x: 0.50, y: 0.16 },
        { slot: 'ED', x: 0.50, y: 0.84 },
        { slot: 'DC', x: 0.62, y: 0.50 },
        { slot: 'P',  x: 0.14, y: 0.50 },
      ],
      awayTokens: [
        { number: 5, x: 0.54, y: 0.50 },
        { number: 7, x: 0.60, y: 0.34 },
        { number: 11, x: 0.60, y: 0.66 },
      ],
      vectors: [
        { type: 'dashed', start: { x: 0.46, y: 0.50 }, end: { x: 0.50, y: 0.50 }, color: '#eab308' },
        { type: 'line', start: { x: 0.50, y: 0.50 }, end: { x: 0.50, y: 0.18 }, color: '#22c55e' },
      ],
    },
  },

  // ======================== PRESIÓN Y ROBO (PRE, 15–16 min) ========================
  {
    id: 'drill_pre_n5',
    code: 'PRE-01',
    category: 'PRE',
    title: 'Disparadores de presión: jaula al nº 5 rival',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 300,
    restSec: 30,
    material: '6 conos · 4 petos · 5 balones · 1 portería F7',
    objective: 'Reconocer los disparadores de presión (pase atrás o balón de espaldas al nº 5 del Mirasol) para saltar juntos y robar alto.',
    coachingPoints: [
      'Disparador 1: pase atrás al portero o al central lento → salta el punta en curva.',
      'Disparador 2: si el nº 5 rival recibe de espaldas, cerramos la jaula entre 2 antes de que se gire.',
      'Robo en campo rival + tiro raso antes de 6 segundos vale 2 goles.',
    ],
    spokenIntro:
      'Presión con disparadores contra la salida del número cinco rival. En cuanto el balón vaya atrás o de espaldas al pivote rival, saltamos juntos en triángulo, cerramos la jaula y tiramos raso tras el robo.',
    layout: {
      ball: { x: 0.72, y: 0.50 },
      cones: [
        { x: 0.46, y: 0.14, color: '#ec4899' },
        { x: 0.46, y: 0.86, color: '#ec4899' },
        { x: 0.46, y: 0.34, color: '#38bdf8' },
        { x: 0.46, y: 0.66, color: '#38bdf8' },
      ],
      zones: [
        { x0: 0.62, y0: 0.32, x1: 0.82, y1: 0.68, color: '#ec4899', label: 'JAULA AL Nº 5', shape: 'ellipse' },
      ],
      homeSlots: [
        { slot: 'DC', x: 0.78, y: 0.56 },
        { slot: 'EI', x: 0.68, y: 0.30 },
        { slot: 'ED', x: 0.68, y: 0.70 },
        { slot: 'C',  x: 0.58, y: 0.50 },
        { slot: 'DI', x: 0.44, y: 0.34 },
        { slot: 'DD', x: 0.44, y: 0.66 },
        { slot: 'P',  x: 0.14, y: 0.50 },
      ],
      awayTokens: [
        { number: 1, x: 0.90, y: 0.50 },
        { number: 5, x: 0.72, y: 0.50 },
        { number: 3, x: 0.78, y: 0.24 },
        { number: 4, x: 0.78, y: 0.76 },
      ],
      vectors: [
        { type: 'dashed', start: { x: 0.78, y: 0.56 }, end: { x: 0.74, y: 0.52 }, color: '#ec4899' },
        { type: 'dashed', start: { x: 0.68, y: 0.30 }, end: { x: 0.70, y: 0.44 }, color: '#ec4899' },
        { type: 'dashed', start: { x: 0.58, y: 0.50 }, end: { x: 0.68, y: 0.50 }, color: '#facc15' },
      ],
    },
  },
  {
    id: 'drill_pre_banda',
    code: 'PRE-02',
    category: 'PRE',
    title: 'Orientar al rival hacia banda y cerrar la trampa',
    playersNeeded: '8–10 jug.',
    series: 4,
    workSec: 180,
    restSec: 60,
    material: '6 conos · 4 petos · 4 balones',
    objective: 'Usar la línea de banda como un defensa más, cerrando el pase interior con carrera curva para robar 2 vs 1 en el pasillo lateral.',
    coachingPoints: [
      'El primero que presiona corre en curva tapando el pase al centro: obliga al rival a ir a la cal.',
      'En cuanto el rival pisa banda, el compañero más cercano cierra el pase paralelo y robamos 2 vs 1.',
      'La línea de banda es nuestra aliada: si le encerramos ahí, se queda sin salida.',
    ],
    spokenIntro:
      'Orientar a banda y trampa de robo. El delantero corre en curva tapando el centro para llevar al rival hacia la línea de banda, donde extremo y defensa cierran dos contra uno para robar.',
    layout: {
      ball: { x: 0.64, y: 0.82 },
      cones: [
        { x: 0.40, y: 0.70, color: '#ec4899' },
        { x: 0.78, y: 0.70, color: '#ec4899' },
        { x: 0.40, y: 0.30, color: '#38bdf8' },
        { x: 0.78, y: 0.30, color: '#38bdf8' },
      ],
      zones: [
        { x0: 0.42, y0: 0.70, x1: 0.78, y1: 0.94, color: '#ec4899', label: 'TRAMPA EN BANDA', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'DC', x: 0.72, y: 0.66 },
        { slot: 'ED', x: 0.62, y: 0.78 },
        { slot: 'DD', x: 0.50, y: 0.82 },
        { slot: 'C',  x: 0.54, y: 0.54 },
        { slot: 'EI', x: 0.60, y: 0.36 },
        { slot: 'DI', x: 0.42, y: 0.42 },
        { slot: 'P',  x: 0.14, y: 0.50 },
      ],
      awayTokens: [
        { number: 4, x: 0.64, y: 0.82 },
        { number: 5, x: 0.66, y: 0.54 },
        { number: 7, x: 0.52, y: 0.86 },
      ],
      vectors: [
        { type: 'curve', start: { x: 0.72, y: 0.66 }, control: { x: 0.68, y: 0.64 }, end: { x: 0.65, y: 0.78 }, color: '#ec4899' },
        { type: 'dashed', start: { x: 0.62, y: 0.78 }, end: { x: 0.63, y: 0.82 }, color: '#facc15' },
      ],
    },
  },
  {
    id: 'drill_pre_alta',
    code: 'PRE-03',
    category: 'PRE',
    title: 'Presión en bloque y robo cerca de portería rival',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 270,
    restSec: 45,
    material: '4 conos · 4 petos · 5 balones · 1 portería F7',
    objective: 'Presionar todos en bloque adelantado en campo rival para robar cerca del área y finalizar en menos de 5 segundos.',
    coachingPoints: [
      'Si presiona el delantero, subimos todos 5 metros con él para no dejar huecos a su espalda.',
      'Mantén vigilancia sobre el pase largo mientras tus compañeros muerden cerca del balón.',
      'Al robar cerca del área, no te compliques: control corto y disparo raso rápido.',
    ],
    spokenIntro:
      'Presión en bloque alto cerca del área rival. Cinco contra cuatro en medio campo ofensivo: si subimos todos juntos, robamos arriba y tiramos raso antes de cinco segundos, el gol vale doble.',
    layout: {
      ball: { x: 0.80, y: 0.34 },
      cones: [
        { x: 0.44, y: 0.14, color: '#ec4899' },
        { x: 0.44, y: 0.86, color: '#ec4899' },
        { x: 0.44, y: 0.40, color: '#22c55e' },
        { x: 0.44, y: 0.60, color: '#22c55e' },
      ],
      zones: [
        { x0: 0.64, y0: 0.12, x1: 0.94, y1: 0.88, color: '#ec4899', label: 'ZONA ROBO = GOL ×2', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'DC', x: 0.78, y: 0.42 },
        { slot: 'EI', x: 0.74, y: 0.24 },
        { slot: 'ED', x: 0.70, y: 0.68 },
        { slot: 'C',  x: 0.62, y: 0.48 },
        { slot: 'DI', x: 0.52, y: 0.30 },
        { slot: 'DD', x: 0.52, y: 0.66 },
        { slot: 'P',  x: 0.18, y: 0.50 },
      ],
      awayTokens: [
        { number: 1, x: 0.92, y: 0.50 },
        { number: 3, x: 0.80, y: 0.34 },
        { number: 4, x: 0.80, y: 0.68 },
        { number: 5, x: 0.68, y: 0.50 },
      ],
      vectors: [
        { type: 'dashed', start: { x: 0.74, y: 0.24 }, end: { x: 0.79, y: 0.33 }, color: '#ec4899' },
        { type: 'dashed', start: { x: 0.78, y: 0.42 }, end: { x: 0.78, y: 0.36 }, color: '#ec4899' },
        { type: 'line', start: { x: 0.78, y: 0.36 }, end: { x: 0.91, y: 0.46 }, color: '#facc15' },
      ],
    },
  },

  // ======================== BALÓN PARADO DEFENSIVO (ABD, 14–16 min) ========================
  {
    id: 'drill_abd_corner',
    code: 'ABD-01',
    category: 'ABD',
    title: 'Defensa de córner en contra: zona + marca y contra',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 300,
    restSec: 30,
    material: '4 conos · 4 petos · 6 balones · 1 portería F7',
    objective: 'Organizar el córner defensivo sin despistes: 2 en zona de área pequeña, 2 marcas firmes, 1 en frontal y 1 listo para salir.',
    coachingPoints: [
      'Cada uno se sabe su sitio antes de que pongan el balón: zona primer palo, marcas y frontal.',
      'Los de marca miran balón y rival a la vez sin agarrar, perfilados hacia fuera.',
      'Al despejar, salimos todos hacia delante juntos buscando al compañero descolgado.',
    ],
    spokenIntro:
      'Balón parado defensivo: córner en contra. Dos protegen zona en el área pequeña, dos marcan al rival viendo balón y jugador, uno vigila el rechace en la frontal y uno sale rápido tras el despeje.',
    layout: {
      ball: { x: 0.04, y: 0.94 },
      cones: [
        { x: 0.14, y: 0.62, color: '#6366f1' },
        { x: 0.14, y: 0.48, color: '#6366f1' },
        { x: 0.28, y: 0.50, color: '#eab308' },
        { x: 0.52, y: 0.50, color: '#22c55e' },
      ],
      zones: [
        { x0: 0.04, y0: 0.34, x1: 0.18, y1: 0.68, color: '#6366f1', label: 'ZONA + MARCA', shape: 'rect' },
        { x0: 0.24, y0: 0.38, x1: 0.34, y1: 0.62, color: '#eab308', label: 'FRONTAL 2.ª', shape: 'ellipse' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.06, y: 0.46 },
        { slot: 'C',  x: 0.12, y: 0.60 },
        { slot: 'DI', x: 0.13, y: 0.46 },
        { slot: 'DD', x: 0.19, y: 0.54 },
        { slot: 'EI', x: 0.19, y: 0.36 },
        { slot: 'ED', x: 0.28, y: 0.52 },
        { slot: 'DC', x: 0.44, y: 0.50 },
      ],
      awayTokens: [
        { number: 7, x: 0.04, y: 0.94 },
        { number: 9, x: 0.21, y: 0.56 },
        { number: 11, x: 0.21, y: 0.36 },
        { number: 5, x: 0.32, y: 0.56 },
      ],
      vectors: [
        { type: 'curve', start: { x: 0.05, y: 0.92 }, control: { x: 0.14, y: 0.76 }, end: { x: 0.14, y: 0.52 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.28, y: 0.52 }, end: { x: 0.44, y: 0.50 }, color: '#22c55e' },
      ],
    },
  },
  {
    id: 'drill_abd_falta',
    code: 'ABD-02',
    category: 'ABD',
    title: 'Falta lateral en contra: barrera, línea y despeje fuera',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 240,
    restSec: 60,
    material: '4 conos · 4 petos · 5 balones · 1 portería F7',
    objective: 'Defender faltas laterales con barrera ordenada por Akon, línea defensiva perfilada y despeje seguro hacia las bandas.',
    coachingPoints: [
      'Akon coloca 1 o 2 en barrera tapando el palo corto y el resto se perfila viendo balón y rival.',
      'No te metas dentro del área pequeña antes de que golpeen: aguanta la línea un paso fuera.',
      'Si despejas de cabeza o pie, hazlo alto y lejos hacia la banda, nunca corto al centro.',
    ],
    spokenIntro:
      'Falta lateral en contra. Akon coloca rápido la barrera de dos jugadores para tapar el centro directo, la defensa se perfila en línea sin dar la espalda al balón y despejamos siempre hacia banda.',
    layout: {
      ball: { x: 0.28, y: 0.84 },
      cones: [
        { x: 0.20, y: 0.72, color: '#6366f1' },
        { x: 0.22, y: 0.68, color: '#6366f1' },
        { x: 0.18, y: 0.30, color: '#facc15' },
        { x: 0.18, y: 0.58, color: '#facc15' },
      ],
      zones: [
        { x0: 0.14, y0: 0.26, x1: 0.24, y1: 0.62, color: '#6366f1', label: 'LÍNEA PERFILADA', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.07, y: 0.44 },
        { slot: 'ED', x: 0.21, y: 0.72 },
        { slot: 'DC', x: 0.22, y: 0.66 },
        { slot: 'C',  x: 0.19, y: 0.54 },
        { slot: 'DI', x: 0.19, y: 0.42 },
        { slot: 'DD', x: 0.19, y: 0.30 },
        { slot: 'EI', x: 0.30, y: 0.46 },
      ],
      awayTokens: [
        { number: 5, x: 0.28, y: 0.84 },
        { number: 9, x: 0.22, y: 0.52 },
        { number: 11, x: 0.22, y: 0.34 },
      ],
      vectors: [
        { type: 'curve', start: { x: 0.28, y: 0.82 }, control: { x: 0.22, y: 0.64 }, end: { x: 0.16, y: 0.40 }, color: '#facc15' },
        { type: 'line', start: { x: 0.18, y: 0.42 }, end: { x: 0.30, y: 0.18 }, color: '#22c55e' },
      ],
    },
  },
  {
    id: 'drill_abd_barrera',
    code: 'ABD-03',
    category: 'ABD',
    title: 'Falta frontal: barrera rápida, rebote y salida',
    playersNeeded: '7–10 jug.',
    series: 3,
    workSec: 240,
    restSec: 60,
    material: '4 conos · 3 petos · 6 balones · 1 portería F7',
    objective: 'Montar la barrera en menos de 5 segundos sin abrir huecos y reaccionar al instante al posible rebote en área propia.',
    coachingPoints: [
      'Un jugador se pone delante del balón para que no saquen rápido mientras Akon coloca la barrera.',
      'Barrera junta hombro con hombro: nadie se abre ni se gira si golpean fuerte.',
      'Los que están fuera de barrera corren al rebote en cuanto sale el tiro, sin quedarse mirando.',
    ],
    spokenIntro:
      'Falta frontal en contra. Montamos la barrera de tres jugadores en menos de cinco segundos a la orden de Akon, sin abrir huecos, y los compañeros de fuera atacan el posible rebote al instante.',
    layout: {
      ball: { x: 0.34, y: 0.50 },
      cones: [
        { x: 0.24, y: 0.45, color: '#6366f1' },
        { x: 0.24, y: 0.50, color: '#6366f1' },
        { x: 0.24, y: 0.55, color: '#6366f1' },
        { x: 0.36, y: 0.50, color: '#facc15' },
      ],
      zones: [
        { x0: 0.10, y0: 0.28, x1: 0.26, y1: 0.72, color: '#6366f1', label: 'BARRERA + REBOTE', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.07, y: 0.56 },
        { slot: 'C',  x: 0.24, y: 0.45 },
        { slot: 'DI', x: 0.24, y: 0.50 },
        { slot: 'DD', x: 0.24, y: 0.55 },
        { slot: 'EI', x: 0.24, y: 0.32 },
        { slot: 'ED', x: 0.24, y: 0.68 },
        { slot: 'DC', x: 0.44, y: 0.50 },
      ],
      awayTokens: [
        { number: 10, x: 0.35, y: 0.50 },
        { number: 9, x: 0.28, y: 0.34 },
        { number: 7, x: 0.28, y: 0.66 },
      ],
      vectors: [
        { type: 'curve', start: { x: 0.34, y: 0.50 }, control: { x: 0.22, y: 0.42 }, end: { x: 0.09, y: 0.44 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.24, y: 0.32 }, end: { x: 0.16, y: 0.40 }, color: '#22c55e' },
      ],
    },
  },

  // ======================== TOMA DE DECISIONES Y JUEGO AÉREO (DEC, 15–16 min) ========================
  {
    id: 'drill_dec_3v2',
    code: 'DEC-01',
    category: 'DEC',
    title: 'Superioridad 3 vs 2: fijar, decidir y tiro raso',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 300,
    restSec: 30,
    material: '4 conos · 4 petos · 6 balones · 1 portería F7',
    objective: 'Decidir en 2 segundos si conducir, filtrar o abrir a banda en 3 vs 2 y finalizar con disparo raso cruzado ante el portero.',
    coachingPoints: [
      'El del balón conduce hacia un defensa para atraerlo: si no lo fijas, no liberas al compañero.',
      'Si el defensa te tapa el pase, tira tú raso al palo lejano sin dudar.',
      'Los dos compañeros abren carriles distintos para darle dos opciones claras al poseedor.',
    ],
    spokenIntro:
      'Toma de decisiones tres contra dos. El poseedor conduce para fijar a un defensa y decide rápido entre pase al espacio o disparo raso cruzado. Si el defensa se hunde, tiro bajo; si salta, pase al libre.',
    layout: {
      ball: { x: 0.48, y: 0.50 },
      cones: [
        { x: 0.46, y: 0.18, color: '#84cc16' },
        { x: 0.46, y: 0.82, color: '#84cc16' },
        { x: 0.72, y: 0.22, color: '#facc15' },
        { x: 0.72, y: 0.78, color: '#facc15' },
      ],
      zones: [
        { x0: 0.48, y0: 0.18, x1: 0.88, y1: 0.82, color: '#84cc16', label: 'DECISIÓN 3v2 + TIRO RASO', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.92, y: 0.50 },
        { slot: 'DC', x: 0.50, y: 0.50 },
        { slot: 'EI', x: 0.54, y: 0.24 },
        { slot: 'ED', x: 0.54, y: 0.76 },
        { slot: 'C',  x: 0.36, y: 0.50 },
        { slot: 'DI', x: 0.36, y: 0.26 },
        { slot: 'DD', x: 0.36, y: 0.74 },
      ],
      awayTokens: [
        { number: 3, x: 0.72, y: 0.40 },
        { number: 4, x: 0.72, y: 0.60 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.50, y: 0.50 }, end: { x: 0.66, y: 0.44 }, color: '#84cc16' },
        { type: 'dashed', start: { x: 0.66, y: 0.44 }, end: { x: 0.80, y: 0.28 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.66, y: 0.44 }, end: { x: 0.80, y: 0.72 }, color: '#38bdf8' },
      ],
    },
  },
  {
    id: 'drill_dec_4v3',
    code: 'DEC-02',
    category: 'DEC',
    title: 'Juego por dentro y por fuera en superioridad 4 vs 3',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 300,
    restSec: 30,
    material: '6 conos · 4 petos · 5 balones · 1 portería F7',
    objective: 'Elegir cuándo atacar por el carril interior y cuándo abrir a bandas en 4 vs 3 según dónde cierre la defensa rival.',
    coachingPoints: [
      'Si la defensa cierra por dentro, abre rápido a banda para atacar 1 vs 1 o centrar raso.',
      'Si la defensa se abre demasiado, pase vertical por el pasillo central al delantero.',
      'Juega con la cabeza arriba antes de recibir para saber ya dónde está el hueco.',
    ],
    spokenIntro:
      'Superioridad cuatro contra tres por dentro y por fuera. Si el rival se junta por el medio, abrimos a banda; si se abre a los lados, filtramos por el pasillo central para buscar portería.',
    layout: {
      ball: { x: 0.44, y: 0.50 },
      cones: [
        { x: 0.40, y: 0.30, color: '#84cc16' },
        { x: 0.74, y: 0.30, color: '#84cc16' },
        { x: 0.40, y: 0.70, color: '#84cc16' },
        { x: 0.74, y: 0.70, color: '#84cc16' },
        { x: 0.40, y: 0.12, color: '#38bdf8' },
        { x: 0.40, y: 0.88, color: '#38bdf8' },
      ],
      zones: [
        { x0: 0.40, y0: 0.30, x1: 0.74, y1: 0.70, color: '#84cc16', label: 'PASILLO DENTRO', shape: 'rect' },
      ],
      homeSlots: [
        { slot: 'P',  x: 0.92, y: 0.50 },
        { slot: 'C',  x: 0.44, y: 0.50 },
        { slot: 'EI', x: 0.54, y: 0.18 },
        { slot: 'ED', x: 0.54, y: 0.82 },
        { slot: 'DC', x: 0.68, y: 0.50 },
        { slot: 'DI', x: 0.32, y: 0.34 },
        { slot: 'DD', x: 0.32, y: 0.66 },
      ],
      awayTokens: [
        { number: 5, x: 0.58, y: 0.50 },
        { number: 3, x: 0.72, y: 0.36 },
        { number: 4, x: 0.72, y: 0.64 },
      ],
      vectors: [
        { type: 'line', start: { x: 0.44, y: 0.50 }, end: { x: 0.54, y: 0.80 }, color: '#facc15' },
        { type: 'dashed', start: { x: 0.54, y: 0.80 }, end: { x: 0.70, y: 0.54 }, color: '#84cc16' },
      ],
    },
  },
  {
    id: 'drill_dec_aereo',
    code: 'DEC-03',
    category: 'DEC',
    title: 'Duelos aéreos S12: perfil, pecho/muslo y continuidad',
    playersNeeded: '8–10 jug.',
    series: 3,
    workSec: 270,
    restSec: 45,
    material: '6 conos · 4 petos · 5 balones',
    objective: 'Ganar balones a media altura de forma segura para 11–12 años: ganar posición con el cuerpo, bajar con pecho o muslo y jugar rápido.',
    coachingPoints: [
      'Primero gana la posición con un paso firme y brazos equilibrados, sin empujar por la espalda.',
      'En S12 prioriza bajar el balón al suelo con pecho o muslo (o toque frontal suave sin miedo).',
      'Quien baja el balón limpio y da un pase correcto en 2 toques suma 2 puntos para su equipo.',
    ],
    spokenIntro:
      'Duelos aéreos adaptados para once y doce años. Lanzamientos bombeados suaves con la mano o pase picado: ganamos la posición con el cuerpo, bajamos el balón con pecho o muslo y conectamos rápido.',
    layout: {
      ball: { x: 0.50, y: 0.50 },
      cones: [
        { x: 0.34, y: 0.20, color: '#84cc16' },
        { x: 0.34, y: 0.80, color: '#84cc16' },
        { x: 0.66, y: 0.20, color: '#84cc16' },
        { x: 0.66, y: 0.80, color: '#84cc16' },
        { x: 0.34, y: 0.50, color: '#facc15' },
        { x: 0.66, y: 0.50, color: '#facc15' },
      ],
      zones: [
        { x0: 0.36, y0: 0.24, x1: 0.64, y1: 0.76, color: '#84cc16', label: 'CONTROL AÉREO S12', shape: 'ellipse' },
      ],
      homeSlots: [
        { slot: 'C',  x: 0.48, y: 0.44 },
        { slot: 'DC', x: 0.52, y: 0.60 },
        { slot: 'DI', x: 0.34, y: 0.32 },
        { slot: 'DD', x: 0.34, y: 0.68 },
        { slot: 'EI', x: 0.66, y: 0.32 },
        { slot: 'ED', x: 0.66, y: 0.68 },
        { slot: 'P',  x: 0.14, y: 0.50 },
      ],
      awayTokens: [
        { number: 5, x: 0.52, y: 0.44 },
        { number: 9, x: 0.48, y: 0.60 },
      ],
      vectors: [
        { type: 'curve', start: { x: 0.34, y: 0.32 }, control: { x: 0.42, y: 0.36 }, end: { x: 0.48, y: 0.44 }, color: '#facc15' },
        { type: 'line', start: { x: 0.48, y: 0.44 }, end: { x: 0.66, y: 0.32 }, color: '#84cc16' },
      ],
    },
  },
];

/**
 * Plantillas completas de 1 h 15 min (75 min):
 *   Calentamiento/Juego (12–15m) + 3 Dinámicas (12–16m) intercaladas con 3 Transiciones de 5 min (Agua + F/H/V).
 */
export const TRAINING_SESSION_TEMPLATES = [
  {
    id: 'tpl_salida_bandas',
    label: 'Salida + Bandas (75m)',
    desc: 'Rondo + Salida 4v3 + 2×1 Banda + Oleadas 3v2 con 3 transiciones 5m',
    drillIds: [
      'drill_ron_4v2',
      'trs_vel_reaccion',
      'drill_sal_4v3',
      'trs_hab_malabares',
      'drill_ban_2x1',
      'trs_fue_equilibrio',
      'drill_ole_3v2',
    ],
  },
  {
    id: 'tpl_tiro_presion',
    label: 'Tiro + Presión (75m)',
    desc: 'Pañuelo + Posesión 4v4+2 + 1v1 Akon + Partido 5v5 con 3 transiciones 5m',
    drillIds: [
      'drill_cal_panuelo',
      'trs_hab_pared',
      'drill_pos_4v4',
      'trs_vel_zigzag',
      'drill_fin_1v1',
      'trs_fue_duelo',
      'drill_tra_partido',
    ],
  },
  {
    id: 'tpl_prepartido_abp',
    label: 'Pre-partido + ABP (75m)',
    desc: 'Relevos Y + 3 carriles + Pared frontal + Córner ABP con 3 transiciones 5m',
    drillIds: [
      'drill_cal_relevos',
      'trs_vel_reaccion',
      'drill_pos_3zonas',
      'trs_hab_malabares',
      'drill_ata_pared',
      'trs_fue_equilibrio',
      'drill_abp_cor',
    ],
  },
  {
    id: 'tpl_antidoto_mirasol',
    label: 'Plan Mirasol-Baco (75m)',
    desc: 'Pañuelo (12m) + Jaula nº5 (16m) + Rechaces tiro raso (16m) + 3v2 tiro bajo (16m) + 3×5m = 75m',
    drillIds: [
      'drill_cal_panuelo',
      'trs_vel_reaccion',
      'drill_pre_n5',
      'trs_hab_pared',
      'drill_seg_rechace',
      'trs_fue_duelo',
      'drill_dec_3v2',
    ],
  },
  {
    id: 'tpl_muralla_defensa',
    label: 'Akon + Muralla + ABP Def (75m)',
    desc: 'Relevos (12m) + 1v1 Akon (16m) + Bloque bajo (16m) + Córner defensivo (16m) + 3×5m = 75m',
    drillIds: [
      'drill_cal_relevos',
      'trs_vel_zigzag',
      'drill_por_1v1',
      'trs_fue_equilibrio',
      'drill_def_bloque',
      'trs_hab_malabares',
      'drill_abd_corner',
    ],
  },
  {
    id: 'tpl_control_decisiones',
    label: 'Salida Akon + Ayudas + 4v3 (75m)',
    desc: 'Akon pies (15m) + Posesión 4v4+2 (14m) + Defensa 2v1 (15m) + 4v3 dentro/fuera (16m) + 3×5m = 75m',
    drillIds: [
      'drill_por_pies',
      'trs_vel_reaccion',
      'drill_pos_4v4',
      'trs_hab_pared',
      'drill_def_2v1',
      'trs_fue_duelo',
      'drill_dec_4v3',
    ],
  },
];

export const DEFAULT_TRAINING_SESSION_IDS = [...TRAINING_SESSION_TEMPLATES[0].drillIds];

export function getTrainingDrillById(id) {
  return TRAINING_DRILLS.find((d) => d.id === id) || TRAINING_DRILLS[0];
}

export function getTrainingCategoryMeta(categoryId) {
  return TRAINING_CATEGORIES.find((c) => c.id === categoryId) || TRAINING_CATEGORIES[0];
}

export function filterTrainingDrills(category = 'ALL', sessionIds = []) {
  if (category === 'SESSION') {
    return (sessionIds || [])
      .map((id) => TRAINING_DRILLS.find((d) => d.id === id))
      .filter(Boolean);
  }
  if (!category || category === 'ALL') return [...TRAINING_DRILLS];
  return TRAINING_DRILLS.filter((d) => d.category === category);
}

export function getDrillDurationMin(drill) {
  if (!drill) return 0;
  const s = Math.max(1, Number(drill.series) || 3);
  const w = Math.max(30, Number(drill.workSec) || 180);
  const r = Math.max(0, Number(drill.restSec) || 45);
  return Math.round((s * w + Math.max(0, s - 1) * r) / 60);
}

export function estimateSessionDurationMin(sessionIds = []) {
  const drills = (sessionIds || [])
    .map((id) => TRAINING_DRILLS.find((d) => d.id === id))
    .filter(Boolean);
  return drills.reduce((acc, d) => acc + getDrillDurationMin(d), 0);
}

/**
 * Genera una sesión equilibrada de ~75 min:
 *   1 Calentamiento/Juego + 3 Dinámicas (combinando las 11 categorías tácticas) intercaladas con 3 Transiciones de 5 min.
 */
export function generateBalancedSession75(seedIndex = 0) {
  const pick = (arr, offset = 0) => arr[(Math.abs(Number(seedIndex) || 0) + offset) % arr.length];
  const cal = TRAINING_DRILLS.filter((d) => d.category === 'CAL');
  const block2 = TRAINING_DRILLS.filter((d) => ['POS', 'POR', 'PRE'].includes(d.category));
  const block3 = TRAINING_DRILLS.filter((d) => ['ATA', 'DEF', 'SEG'].includes(d.category));
  const block4 = TRAINING_DRILLS.filter((d) => ['TRA', 'ABP', 'ABD', 'DEC'].includes(d.category));
  const trsVel = TRAINING_DRILLS.filter((d) => d.code.startsWith('5M-VEL'));
  const trsHab = TRAINING_DRILLS.filter((d) => d.code.startsWith('5M-HAB'));
  const trsFue = TRAINING_DRILLS.filter((d) => d.code.startsWith('5M-FUE'));

  return [
    pick(cal, 0).id,
    pick(trsVel, 0).id,
    pick(block2, 1).id,
    pick(trsHab, 0).id,
    pick(block3, 2).id,
    pick(trsFue, 1).id,
    pick(block4, 1).id,
  ];
}

const PRACTICE_OPP_ROLE_BY_CAT = {
  CAL: 'PRE',
  POS: 'PRE',
  ATA: 'DEF',
  TRA: 'OP',
  ABP: 'DEF',
  POR: 'ATA',
  DEF: 'ATA',
  SEG: 'OP',
  PRE: 'SAL',
  ABD: 'ATA',
  DEC: 'OP',
  TRS: 'OP',
};

const PRACTICE_HOME_ROLE_BY_SLOT = {
  P: 'POR',
  DD: 'DEF',
  DI: 'DEF',
  C: 'DEF',
  CI: 'DEF',
  CD: 'DEF',
  BD: 'MED',
  BI: 'MED',
  MC: 'MED',
  EI: 'EXT',
  ED: 'EXT',
  DC: 'DEL',
};

const SLOT_FAMILY = {
  P: ['P'],
  C: ['C', 'DD', 'DI', 'MC'],
  DD: ['DD', 'C', 'DI', 'BD', 'ED'],
  DI: ['DI', 'C', 'DD', 'BI', 'EI'],
  MC: ['MC', 'C', 'BD', 'BI', 'ED', 'EI'],
  BD: ['BD', 'ED', 'DD', 'MC'],
  BI: ['BI', 'EI', 'DI', 'MC'],
  ED: ['ED', 'EI', 'DC', 'BD', 'DD'],
  EI: ['EI', 'ED', 'DC', 'BI', 'DI'],
  DC: ['DC', 'ED', 'EI', 'MC'],
};

function pickPlayerForSlot(slot, pool, used) {
  const candidates = pool.filter((p) => p && !used.has(p.id));
  if (!candidates.length) return null;

  // 1) Coincidencia exacta en posición principal
  const exact = candidates.find((p) => (p.primaryPos || p.primarySlot) === slot);
  if (exact) return exact;

  // 2) Coincidencia en posiciones secundarias respetando el orden de preferencia (`secondaryPos[]`)
  const secMatches = candidates
    .filter((p) => Array.isArray(p.secondaryPos) && p.secondaryPos.includes(slot))
    .sort((a, b) => a.secondaryPos.indexOf(slot) - b.secondaryPos.indexOf(slot));
  if (secMatches.length) return secMatches[0];

  // 3) Familia posicional compatible (evitando sacar al portero P a campo salvo último recurso)
  const family = SLOT_FAMILY[slot] || [];
  const outfieldPool = slot === 'P' ? candidates : candidates.filter((p) => (p.primaryPos || p.primarySlot) !== 'P');
  const searchPool = outfieldPool.length ? outfieldPool : candidates;
  for (const famSlot of family) {
    const famPrim = searchPool.find((p) => (p.primaryPos || p.primarySlot) === famSlot);
    if (famPrim) return famPrim;
    const famSec = searchPool.find((p) => Array.isArray(p.secondaryPos) && p.secondaryPos.includes(famSlot));
    if (famSec) return famSec;
  }

  // 4) Fallback al primer jugador libre (protegiendo al portero para slots de campo)
  return searchPool[0] || candidates[0] || null;
}

function adaptCopyToTeam(text, gkName) {
  const str = String(text || '');
  if (!str || !gkName || gkName === 'Akon') return str;
  return str.replace(/\bAkon\b/g, gkName);
}

/**
 * Adapta los slots del ejercicio a los jugadores reales disponibles de un equipo.
 * Asigna roles de práctica (sin etiquetas de rival `R#`) sin mutar el ejercicio base.
 */
export function resolveDrillToPlayers(drill, players = []) {
  const list = Array.isArray(players) ? players : [];
  const avail = list.filter((p) => p && p.available !== false && p.callupStatus !== 'absent');
  const pool = avail.length >= 7 ? avail : list;
  const used = new Set();

  const homeTokens = (drill?.layout?.homeSlots || []).map((st, idx) => {
    const pick = pickPlayerForSlot(st.slot, pool, used);
    if (pick) used.add(pick.id);
    const practiceRole = st.role || PRACTICE_HOME_ROLE_BY_SLOT[st.slot] || st.slot || 'JUG';
    return {
      id: `tr_h_${idx}`,
      slot: st.slot,
      practiceRole,
      x: st.x,
      y: st.y,
      playerId: pick?.id || null,
    };
  });

  const defaultOppRole = PRACTICE_OPP_ROLE_BY_CAT[drill?.category] || 'OP';
  const awayTokens = (drill?.layout?.awayTokens || []).map((a, idx) => {
    const rawRole = String(a.role || a.practiceRole || defaultOppRole).trim().toUpperCase();
    const safeRole = /^R\d*$/i.test(rawRole) ? 'OP' : rawRole;
    return {
      id: `tr_a_${idx}`,
      number: a.number ?? idx + 1,
      slot: safeRole,
      practiceRole: safeRole,
      isPracticeOpposition: true,
      x: a.x,
      y: a.y,
    };
  });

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
 * Adaptador puro `resolveTrainingForTeam(training, team, options)`:
 * Resuelve cualquier plantilla o sesión de entreno reutilizable a los roles y jugadores
 * de un equipo concreto SIN mutar nunca la plantilla base ni `TRAINING_DRILLS`.
 */
export function resolveTrainingForTeam(training, team, { attendance = null } = {}) {
  const teamPlayers = Array.isArray(team?.players) ? team.players : [];
  const effectivePlayers = attendance && typeof attendance === 'object'
    ? teamPlayers.map((p) => ({
        ...p,
        available: attendance[p.id] === false ? false : p.available !== false,
      }))
    : teamPlayers.map((p) => ({ ...p }));

  const gkPlayer = effectivePlayers.find((p) => (p.primaryPos || p.primarySlot) === 'P' && p.available !== false)
    || teamPlayers.find((p) => (p.primaryPos || p.primarySlot) === 'P')
    || null;
  const gkName = gkPlayer?.name || 'el portero';
  const byId = new Map(teamPlayers.map((p) => [p.id, p]));

  const rawDrillIds = Array.isArray(training)
    ? training
    : Array.isArray(training?.drillIds)
      ? training.drillIds
      : training?.id && TRAINING_DRILLS.some((d) => d.id === training.id)
        ? [training.id]
        : [...DEFAULT_TRAINING_SESSION_IDS];

  const drillConfigs = training && typeof training === 'object' && !Array.isArray(training) && training.drillConfigs
    ? training.drillConfigs
    : {};

  const validDrills = rawDrillIds
    .map((id) => TRAINING_DRILLS.find((d) => d.id === id))
    .filter(Boolean);

  const list = validDrills.length ? validDrills : [TRAINING_DRILLS[0]];
  const total = list.length;

  const resolvedDrills = list.map((drill, idx) => {
    const cfg = drillConfigs[drill.id] || {};
    const series = Math.max(1, Math.min(10, Math.round(Number(cfg.series ?? drill.series) || 3)));
    const workSec = Math.max(15, Math.min(1200, Math.round(Number(cfg.workSec ?? drill.workSec) || 180)));
    const restSec = Math.max(0, Math.min(600, Math.round(Number(cfg.restSec ?? drill.restSec) || 45)));
    const durationMin = Math.round((series * workSec + Math.max(0, series - 1) * restSec) / 60);
    const board = resolveDrillToPlayers(drill, effectivePlayers);

    const assignments = board.homeTokens.map((tok) => {
      const pl = tok.playerId ? byId.get(tok.playerId) : null;
      return {
        tokenId: tok.id,
        slot: tok.slot,
        practiceRole: tok.practiceRole,
        playerId: pl?.id || null,
        playerName: pl?.name || tok.slot,
        dorsal: pl ? (pl.dorsal ?? pl.number) : null,
      };
    });

    return {
      index: idx,
      total,
      drillId: drill.id,
      code: drill.code,
      category: drill.category,
      title: adaptCopyToTeam(drill.title, gkName),
      isTransition: Boolean(drill.isTransition),
      transitionFocus: drill.transitionFocus || null,
      playersNeeded: drill.playersNeeded || '',
      material: drill.material || '',
      series,
      workSec,
      restSec,
      durationMin,
      objective: adaptCopyToTeam(drill.objective, gkName),
      coachingPoints: (drill.coachingPoints || []).map((pt) => adaptCopyToTeam(pt, gkName)),
      spokenIntro: adaptCopyToTeam(drill.spokenIntro, gkName),
      assignments,
      board,
    };
  });

  return {
    templateId: (training && !Array.isArray(training) && training.id) || null,
    name: (training && !Array.isArray(training) && (training.name || training.label)) || 'Sesión de entrenamiento',
    date: (training && !Array.isArray(training) && training.date) || new Date().toISOString().slice(0, 10),
    teamId: team?.id || team?.team_id || null,
    teamName: team?.name || 'Equipo',
    teamShortName: team?.shortName || team?.name || 'EQUIPO',
    teamColor: team?.color || '#d91b24',
    totalDurationMin: resolvedDrills.reduce((acc, d) => acc + d.durationMin, 0),
    drillIds: resolvedDrills.map((d) => d.drillId),
    drills: resolvedDrills,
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
  const rem = Math.max(0, (Number(timer.remainingSec) || 0) - dt);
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

// ======================== v3.1: DIFICULTAD Y VARIANTES (46 ejercicios) ========================
export const DRILL_ADAPTATIONS = {
  drill_ron_4v2: {
    difficulty: 'Fácil',
    easierVariant: 'Amplía el cuadrado 3 metros y permite 3 toques libres para ganar confianza en el pase.',
    harderVariant: 'Reduce el espacio a 10×10 metros, máximo 2 toques y el apoyo interior juega a 1 toque.',
  },
  drill_cal_panuelo: {
    difficulty: 'Fácil',
    easierVariant: 'Coloca la portería más cerca y permite conducir sin oposición los primeros 3 metros.',
    harderVariant: 'Llama dos dorsales a la vez para jugar 2 vs 2 y obliga a definir raso en menos de 6 segundos.',
  },
  drill_cal_cazadores: {
    difficulty: 'Fácil',
    easierVariant: 'Juega con solo 1 cazador sin balón y un cuadrado amplio para practicar giros cómodos.',
    harderVariant: 'Mete 3 cazadores a la vez y pide conducir únicamente con la pierna menos hábil.',
  },
  drill_cal_relevos: {
    difficulty: 'Fácil',
    easierVariant: 'Aumenta la distancia entre conos para controlar en 2 toques antes de devolver la pared.',
    harderVariant: 'Obliga a jugar la pared a 1 toque y cronometra qué fila completa antes 8 rondas sin fallos.',
  },
  drill_sal_4v3: {
    difficulty: 'Medio',
    easierVariant: 'Empieza con solo 2 presionantes para que Akon y los centrales encuentren siempre al hombre libre.',
    harderVariant: 'Sube a 4 presionantes en el último minuto y limita a 2 toques en zona de iniciación.',
  },
  drill_pos_4v4: {
    difficulty: 'Medio',
    easierVariant: 'Los comodines exteriores son intocables y tienen toques libres para asegurar continuidad.',
    harderVariant: 'Los comodines juegan a 1 toque y cada cambio de lado completo suma 2 puntos.',
  },
  drill_pos_3zonas: {
    difficulty: 'Medio',
    easierVariant: 'Permite cruzar al carril siguiente en conducción si el defensor no cierra el pasillo.',
    harderVariant: 'Exige un tercer hombre obligatorio (pase atrás y ruptura) para poder pasar al último carril.',
  },
  drill_pos_porterias: {
    difficulty: 'Medio',
    easierVariant: 'Haz las 4 miniporterías de 3 metros de ancho y sin límite de toques para facilitar goles.',
    harderVariant: 'Para validar el gol en una miniportería hay que haber dado al menos 4 pases previos.',
  },
  drill_ban_2x1: {
    difficulty: 'Medio',
    easierVariant: 'El defensa de banda solo puede defender dentro del pasillo exterior sin entrar al área.',
    harderVariant: 'Añade un segundo defensa que entra a los 3 segundos para obligar a resolver el 2×1 rápido.',
  },
  drill_fin_1v1: {
    difficulty: 'Fácil',
    easierVariant: 'El atacante sale con 2 metros de ventaja para practicar el tiro raso cruzado ante Akon.',
    harderVariant: 'El defensa sale a la par desde atrás y solo valen goles con tiro raso pegado al palo.',
  },
  drill_ata_pared: {
    difficulty: 'Medio',
    easierVariant: 'Haz primero la pared contra un defensa pasivo que solo estorba la línea de pase.',
    harderVariant: 'Pon un defensa real siguiendo el desmarque y obliga a definir a 1 toque tras la devolución.',
  },
  drill_ata_centros: {
    difficulty: 'Medio',
    easierVariant: 'Los centros van rasos y sin oposición defensiva para clavar el timing al primer y segundo palo.',
    harderVariant: 'Añade 2 defensas marcando en el área y alterna centros rasos y bombeados sin avisar.',
  },
  drill_ole_3v2: {
    difficulty: 'Medio',
    easierVariant: 'Da 12 segundos para finalizar y deja que los 2 defensas esperen en frontal del área.',
    harderVariant: 'Limita la oleada a 7 segundos y exige que los atacantes replieguen al sprint tras el tiro.',
  },
  drill_pre_5s: {
    difficulty: 'Difícil',
    easierVariant: 'Da 7 segundos para robar y permite que el equipo que roba sume punto solo con dar 2 pases.',
    harderVariant: 'Reduce la ventana a 4 segundos y exige finalizar a portería para que cuente el robo.',
  },
  drill_tra_partido: {
    difficulty: 'Medio',
    easierVariant: 'Juega a toques libres en campo completo con goles normales y cambios cada 2 minutos.',
    harderVariant: 'El gol tras robo en campo rival o con tiro raso vale doble; si no repliegan todos, gol rival doble.',
  },
  drill_abp_cor: {
    difficulty: 'Medio',
    easierVariant: 'Ensaya primero los desmarques al 1.º y 2.º palo con defensa sombra (sin contacto).',
    harderVariant: 'Defensa real al 100 % y si despejan tienen 6 segundos para montar contraataque a miniportería.',
  },
  drill_abp_falta: {
    difficulty: 'Medio',
    easierVariant: 'Coloca el balón más cerca de la frontal y practica el centro con golpeo suave sin barrera.',
    harderVariant: 'Mete barrera de 2 jugadores, marcas pegadas y exige ataque sincronizado al 2.º palo.',
  },
  drill_abp_saque: {
    difficulty: 'Fácil',
    easierVariant: 'Sin presión en el receptor inicial para mecanizar la devolución al sacador y cambio de banda.',
    harderVariant: 'El rival presiona al instante del saque y hay que cambiar de orientación en menos de 4 segundos.',
  },
  trs_vel_reaccion: {
    difficulty: 'Fácil',
    easierVariant: 'Usa solo 2 colores (verde y rojo) con salidas cortas de 5 metros y más tiempo de agua.',
    harderVariant: 'Añade un 4.º color sorpresa con giro de 180 grados y salida con balón controlado.',
  },
  trs_hab_malabares: {
    difficulty: 'Fácil',
    easierVariant: 'Permite un bote en el suelo entre toque y toque para que todos superen su récord.',
    harderVariant: 'Alterna pie derecho e izquierdo sin bote y termina con control dormido en la planta.',
  },
  trs_fue_equilibrio: {
    difficulty: 'Fácil',
    easierVariant: 'Reduce planchas a 10 segundos y saltos a pies juntos suaves priorizando buena postura.',
    harderVariant: 'Añade apoyo a una pierna con pase suave de balón entre parejas manteniendo el equilibrio.',
  },
  trs_vel_zigzag: {
    difficulty: 'Fácil',
    easierVariant: 'Separa los conos 2 metros para slalom amplio sin balón antes de hidratar.',
    harderVariant: 'Haz el slalom conduciendo con el interior-exterior de un solo pie y sprint final de 6 metros.',
  },
  trs_hab_pared: {
    difficulty: 'Fácil',
    easierVariant: 'A 2 toques (control + pase) con separación corta de 4 metros usando el interior.',
    harderVariant: 'A 1 toque alternando derecha e izquierda sin que el balón salga del pasillo de conos.',
  },
  trs_fue_duelo: {
    difficulty: 'Medio',
    easierVariant: 'Duelo de protección de solo 8 segundos y sin empujones, enfocando el brazo de distancia.',
    harderVariant: 'Si el poseedor aguanta 15 segundos y gira hacia el cono libre, suma punto extra.',
  },
  drill_por_1v1: {
    difficulty: 'Medio',
    easierVariant: 'El delantero sale desde más lejos y solo puede conducir en línea recta hacia Akon.',
    harderVariant: 'El delantero elige perfil izquierdo o derecho al último momento y puede amagar antes de definir.',
  },
  drill_por_blocajes: {
    difficulty: 'Fácil',
    easierVariant: 'Lanzamientos con la mano a media velocidad para clavar manos en triángulo y caída lateral.',
    harderVariant: 'Añade un rebote inmediato con segundo tirador si Akon no bloca limpio al primer intento.',
  },
  drill_por_pies: {
    difficulty: 'Medio',
    easierVariant: 'El rival solo puede presionar hasta el borde del área para dar tiempo al control de Akon.',
    harderVariant: 'Presión real hasta el área pequeña y Akon debe cambiar de banda en máximo 2 toques.',
  },
  drill_por_aereo: {
    difficulty: 'Medio',
    easierVariant: 'Envíos bombeados suaves con la mano y sin delanteros molestando en el área pequeña.',
    harderVariant: 'Centros con el pie desde banda con 2 atacantes entrando y Akon eligiendo entre blocar o puños.',
  },
  drill_por_colocacion: {
    difficulty: 'Medio',
    easierVariant: 'Un pase pausado entre estaciones para que Akon llegue siempre quieto a la bisectriz.',
    harderVariant: 'Disparos a 1 toque tras el cambio de lado para entrenar desplazamiento rápido y frenada.',
  },
  drill_def_1v1: {
    difficulty: 'Medio',
    easierVariant: 'Estrecha el carril 2 metros para ayudar al defensa a orientar hacia la línea exterior.',
    harderVariant: 'Ensancha el carril y permite que el atacante elija cualquiera de dos puertas de conos.',
  },
  drill_def_repliegue: {
    difficulty: 'Medio',
    easierVariant: 'El rival da un pase obligatorio hacia atrás al robar para dar 2 segundos extra al repliegue.',
    harderVariant: 'El rival ataca vertical al primer toque sin esperar, obligando a un sprint inmediato por dentro.',
  },
  drill_def_bloque: {
    difficulty: 'Difícil',
    easierVariant: 'Defensa de 5+P contra 4 atacantes para facilitar las coberturas y el acordeón.',
    harderVariant: 'Igualdad 4+P vs 4 con tiros permitidos desde frontal si la línea se hunde demasiado.',
  },
  drill_def_2v1: {
    difficulty: 'Difícil',
    easierVariant: 'El compañero de ayuda entra al primer segundo desde más cerca para reducir el 1 vs 2.',
    harderVariant: 'Retrasa la entrada de la ayuda a 4 segundos y premia con 2 puntos si evita el tiro.',
  },
  drill_def_banda: {
    difficulty: 'Medio',
    easierVariant: 'El extremo tiene que controlar antes de centrar para dar tiempo a tapar y cerrar palos.',
    harderVariant: 'Permite pared previa en banda y llegada de un tercer rematador desde segunda línea.',
  },
  drill_seg_rechace: {
    difficulty: 'Medio',
    easierVariant: 'El primer disparo va siempre suave y centrado para trabajar la carrera al rechace sin caos.',
    harderVariant: 'Solo valen los goles de rechace si el remate es raso y antes de 2 segundos tras la parada.',
  },
  drill_seg_despeje: {
    difficulty: 'Medio',
    easierVariant: 'Envío bombeado con la mano al centro para controlar bien las distancias de cobertura.',
    harderVariant: 'Saque largo real con el pie y obligación de finalizar en 6 segundos tras ganar la caída.',
  },
  drill_seg_divididos: {
    difficulty: 'Medio',
    easierVariant: 'Balón dividido raso en el círculo central para practicar anticipación y cuerpo firme.',
    harderVariant: 'Balón dividido a media altura y los comodines juegan a 1 toque para acelerar el ritmo.',
  },
  drill_pre_n5: {
    difficulty: 'Difícil',
    easierVariant: 'El míster anuncia el disparador («¡YA!») cuando recibe el nº 5 para saltar todos a la vez.',
    harderVariant: 'Sin señal del míster: el equipo lee solo el pase atrás o al pivote y roba en menos de 5 segundos.',
  },
  drill_pre_banda: {
    difficulty: 'Medio',
    easierVariant: 'Marca con conos la línea de carrera curva del delantero para cerrar el pase interior.',
    harderVariant: 'Si el rival logra cambiar al lado contrario, cambia el bloque entero antes de que progrese.',
  },
  drill_pre_alta: {
    difficulty: 'Difícil',
    easierVariant: 'Superioridad 5 vs 3 en campo rival para garantizar robos frecuentes y confianza.',
    harderVariant: 'Igualdad 5 vs 5 con portería de conos atrás para castigar si no subimos juntos en bloque.',
  },
  drill_abd_corner: {
    difficulty: 'Medio',
    easierVariant: 'Coloca conos en cada marca/zona y ensaya 3 lanzamientos con el rival al 70 % de intensidad.',
    harderVariant: 'Córners seguidos desde ambos lados con rechace en la frontal y salida obligatoria tras despeje.',
  },
  drill_abd_falta: {
    difficulty: 'Medio',
    easierVariant: 'Ensaya primero la colocación rápida de la barrera y la línea perfilada antes de que golpeen.',
    harderVariant: 'El rival puede elegir entre centro al 2.º palo o pase raso a la frontal sin avisar.',
  },
  drill_abd_barrera: {
    difficulty: 'Fácil',
    easierVariant: 'Practica con tiros colocados suaves para perder el miedo en la barrera y reaccionar al rebote.',
    harderVariant: 'El árbitro pita rápido: solo 4 segundos para montar la barrera y cerrar todos los rechaces.',
  },
  drill_dec_3v2: {
    difficulty: 'Medio',
    easierVariant: 'Sin límite de tiempo y con los defensas esperando en la frontal para leer bien el 3 vs 2.',
    harderVariant: 'Máximo 6 segundos para decidir y el gol con disparo raso cruzado vale doble.',
  },
  drill_dec_4v3: {
    difficulty: 'Difícil',
    easierVariant: 'El pasillo interior está marcado con conos anchos y solo puede entrar 1 defensa ahí.',
    harderVariant: 'Obliga a tocar al menos una banda antes de filtrar por dentro y finalizar en menos de 10 segundos.',
  },
  drill_dec_aereo: {
    difficulty: 'Fácil',
    easierVariant: 'Lanzamiento suave con la mano sin oposición para dominar el control con pecho y muslo.',
    harderVariant: 'Duelo real 1 vs 1 por la posición con pase picado y obligación de conectar a 2 toques.',
  },
};

export function getDrillAdaptation(drillOrId) {
  const id = typeof drillOrId === 'string' ? drillOrId : drillOrId?.id;
  return (
    DRILL_ADAPTATIONS[id] || {
      difficulty: 'Medio',
      easierVariant: 'Amplía el espacio 3 metros y da toques libres para ganar confianza.',
      harderVariant: 'Reduce el espacio y limita a máximo 2 toques para subir el ritmo.',
    }
  );
}

// ======================== v3.1: BUSCADOR Y FILTROS INMEDIATOS ========================
function normSearch(text = '') {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function parseDrillMinPlayers(playersNeeded = '') {
  const m = String(playersNeeded || '').match(/(\d+)/);
  return m ? Number(m[1]) : 6;
}

const SEARCH_SYNONYMS = [
  ['tiro bajo', ['tiro raso', 'raso', 'palos', 'portero alto', 'estiradas rasas']],
  ['tiros bajos', ['tiro raso', 'raso', 'palos', 'estiradas rasas']],
  ['segundas jugadas', ['segunda jugada', 'segundo balon', 'rechace', 'divididos']],
  ['segunda jugada', ['segundas jugadas', 'segundo balon', 'rechace', 'divididos']],
  ['portero', ['akon', 'blocaje', 'estirada', 'achique', 'bajo palos']],
  ['balon parado', ['corner', 'falta', 'barrera', 'abp', 'saque']],
];

export function searchTrainingDrills(drills = TRAINING_DRILLS, { query = '', maxPlayers = 'all', material = 'all' } = {}) {
  const q = normSearch(query);
  const maxPl = maxPlayers && maxPlayers !== 'all' ? Number(maxPlayers) : null;
  const mat = normSearch(material);

  return (drills || []).filter((d) => {
    if (maxPl && Number.isFinite(maxPl)) {
      if (parseDrillMinPlayers(d.playersNeeded) > maxPl) return false;
    }

    if (mat && mat !== 'all') {
      const mNorm = normSearch(d.material);
      if (mat === 'conos' && !mNorm.includes('cono')) return false;
      if (mat === 'petos' && !mNorm.includes('peto')) return false;
      if (mat === 'porteria' && !mNorm.includes('porteria')) return false;
      if (mat === 'sin_porteria' && mNorm.includes('porteria')) return false;
    }

    if (!q) return true;

    const adapt = getDrillAdaptation(d);
    const haystack = normSearch(
      [
        d.code,
        d.title,
        d.objective,
        d.material,
        d.category,
        d.transitionFocus,
        d.spokenIntro,
        ...(d.coachingPoints || []),
        adapt.difficulty,
        adapt.easierVariant,
        adapt.harderVariant,
      ]
        .filter(Boolean)
        .join(' ')
    );

    if (haystack.includes(q)) return true;

    // Check synonym expansion for common coach terms ("tiro bajo", "segundas jugadas", etc.)
    for (const [phrase, alts] of SEARCH_SYNONYMS) {
      if (q.includes(phrase) || phrase.includes(q)) {
        if (alts.some((alt) => haystack.includes(alt))) return true;
      }
    }

    // Multi-word AND match
    const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
    if (tokens.length > 1 && tokens.every((tok) => haystack.includes(tok))) return true;

    return false;
  });
}

// ======================== v3.1: RECOMENDADOR SEGÚN DATOS REALES DEL RIVAL ========================
export function computeRivalTrainingRecommendations({ rival = null, assistantSuggestions = [] } = {}) {
  const rivalName = String(rival?.name || '').trim();
  const isNamedRival = rivalName && rivalName.toUpperCase() !== 'RIVAL';
  const labelPrefix = isNamedRival ? `Recomendado vs ${rivalName}` : 'Recomendado vs Rival';

  const scores = new Map();
  const addRec = (drillId, weight, reason) => {
    const cur = scores.get(drillId) || { score: 0, reasons: [] };
    cur.score += weight;
    if (reason && !cur.reasons.includes(reason)) cur.reasons.push(reason);
    scores.set(drillId, cur);
  };

  const style = rival?.style || {};
  const formation = String(rival?.formation || '').trim();
  const threats = Array.isArray(rival?.threats) ? rival.threats : [];
  const allThreatTags = new Set();
  threats.forEach((th) => {
    (th?.tags || []).forEach((t) => allThreatTags.add(String(t)));
  });

  // 1. Estilo guardado del rival (solo si existe)
  if (style.block === 'high') {
    addRec('drill_sal_4v3', 3, 'Rival presiona en bloque alto');
    addRec('drill_por_pies', 3, 'Rival presiona en bloque alto (salida con Akon)');
    addRec('drill_dec_4v3', 2, 'Superar presión alta por dentro/fuera');
  } else if (style.block === 'low') {
    addRec('drill_ban_2x1', 3, 'Abrir bloque bajo rival por banda');
    addRec('drill_ata_pared', 3, 'Romper bloque bajo con pared frontal');
    addRec('drill_dec_3v2', 2, 'Decidir ante defensa cerrada');
  }

  if (style.buildUp === 'short') {
    addRec('drill_pre_n5', 3, 'Rival sale en corto desde atrás');
    addRec('drill_pre_banda', 2, 'Orientar salida rival hacia banda');
    addRec('drill_pre_alta', 2, 'Robo alto cerca de portería rival');
  } else if (style.buildUp === 'direct') {
    addRec('drill_seg_despeje', 3, 'Rival juega directo (segundas jugadas)');
    addRec('drill_dec_aereo', 3, 'Duelos aéreos ante juego directo rival');
    addRec('drill_por_aereo', 2, 'Salidas por alto de Akon');
  } else if (style.buildUp === 'wide') {
    addRec('drill_def_banda', 3, 'Rival ataca por bandas');
    addRec('drill_pre_banda', 2, 'Cerrar trampa en banda');
  }

  if (style.transitions === 'fast') {
    addRec('drill_def_repliegue', 3, 'Rival hace transiciones rápidas');
    addRec('drill_pre_5s', 2, 'Frenar contra rival en 5 segundos');
    addRec('drill_def_2v1', 2, 'Temporizar inferioridad en contra rival');
  }

  // 2. Formación guardada del rival
  if (formation === '2-3-1' || formation === '1-2-3-1') {
    addRec('drill_pre_n5', 2, `Rival en ${formation}: cerrar salida del pivote`);
    addRec('drill_seg_rechace', 2, `Rival en ${formation}: segundas jugadas`);
  } else if (formation === '3-2-1' || formation === '3-1-2') {
    addRec('drill_ban_2x1', 2, `Rival en ${formation}: superioridad por fuera`);
  }

  // 3. Etiquetas de peligro guardadas en rival.threats
  if (allThreatTags.has('ABP')) {
    addRec('drill_abd_corner', 4, 'Rival peligroso en ABP');
    addRec('drill_abd_falta', 3, 'Rival peligroso en faltas laterales');
    addRec('drill_por_aereo', 2, 'Seguridad aérea de Akon en ABP');
  }
  if (allThreatTags.has('Velocidad')) {
    addRec('drill_def_repliegue', 4, 'Rival con peligro de Velocidad');
    addRec('drill_def_bloque', 3, 'Proteger espalda ante rival rápido');
    addRec('drill_def_2v1', 2, 'Temporizar ante rival rápido');
  }
  if (allThreatTags.has('1v1')) {
    addRec('drill_def_1v1', 4, 'Rival con peligro de 1v1');
    addRec('drill_por_1v1', 3, 'Achique 1v1 de Akon');
    addRec('drill_def_2v1', 2, 'Ayudas defensivas ante 1v1');
  }
  if (allThreatTags.has('Gol')) {
    addRec('drill_por_blocajes', 3, 'Rival con peligro de Gol');
    addRec('drill_seg_rechace', 3, 'Evitar rechaces ante goleador rival');
    addRec('drill_def_bloque', 2, 'Cerrar tiros frontales');
  }
  if (allThreatTags.has('Peligro')) {
    addRec('drill_def_bloque', 2, 'Rival con jugador marcado Peligro');
    addRec('drill_pre_n5', 2, 'Cortar suministro al jugador Peligro');
  }

  // 4. Notas reales guardadas del rival y alertas activas del asistente táctico (sin inventar)
  const rawContext = normSearch(
    [
      rival?.notes || '',
      ...(assistantSuggestions || []).map((s) => `${s?.title || ''} ${s?.detail || ''} ${s?.message || ''}`),
    ].join(' ')
  );

  if (rawContext) {
    if (/(segunda|rechace|dividid|rebote)/.test(rawContext)) {
      addRec('drill_seg_rechace', 5, 'Nota/alerta rival: segundas jugadas');
      addRec('drill_seg_despeje', 4, 'Nota/alerta rival: segundo balón');
      addRec('drill_seg_divididos', 3, 'Nota/alerta rival: balones divididos');
    }
    if (/(tiro bajo|tiros bajos|raso|portero alto|portero grande)/.test(rawContext)) {
      addRec('drill_seg_rechace', 5, 'Nota rival: portero alto / tiros bajos');
      addRec('drill_dec_3v2', 5, 'Nota rival: definición rasa en 3v2');
      addRec('drill_fin_1v1', 4, 'Nota rival: tiros rasos en 1v1');
    }
    if (/(nº\s*5|numero 5|pivote|sale por|presion alta|presiona alto)/.test(rawContext)) {
      addRec('drill_pre_n5', 5, 'Nota rival: presión sobre su pivote/salida');
      addRec('drill_sal_4v3', 4, 'Nota rival: superar presión alta');
      addRec('drill_por_pies', 3, 'Nota rival: salida con Akon');
    }
    if (/(corner|falta|balon parado|abp)/.test(rawContext)) {
      addRec('drill_abd_corner', 4, 'Nota/alerta rival: balón parado defensivo');
      addRec('drill_abd_falta', 3, 'Nota/alerta rival: faltas laterales');
    }
    if (/(banda|extremo|centro)/.test(rawContext)) {
      addRec('drill_def_banda', 4, 'Nota/alerta rival: defender banda');
      addRec('drill_ban_2x1', 3, 'Nota/alerta rival: atacar banda');
    }
  }

  // Solo emitir recomendaciones si hay señales reales (evita inventar sobre un rival vacío por defecto)
  const hasRealSignals =
    Boolean(rival?.notes && String(rival.notes).trim()) ||
    threats.length > 0 ||
    isNamedRival ||
    style.block !== 'mid' ||
    style.buildUp !== 'short' ||
    style.transitions !== 'fast' ||
    (assistantSuggestions || []).length > 0;

  const byDrillId = {};
  const orderedIds = [];

  if (hasRealSignals) {
    const entries = [...scores.entries()]
      .filter(([, v]) => v.score >= 2)
      .sort((a, b) => b[1].score - a[1].score);
    for (const [drillId, info] of entries) {
      byDrillId[drillId] = {
        score: info.score,
        badge: labelPrefix,
        reasons: info.reasons,
      };
      orderedIds.push(drillId);
    }
  }

  return {
    rivalName: rivalName || 'Rival',
    badge: labelPrefix,
    hasRecommendations: orderedIds.length > 0,
    orderedIds,
    byDrillId,
  };
}

// ======================== v3.1: PLANIFICADOR SEMANAL Y DE MES ========================
export function getIsoWeekKey(dateStr = '') {
  const clean = String(dateStr || '').slice(0, 10);
  const parts = clean.split('-').map(Number);
  const d = parts.length === 3 && parts.every(Number.isFinite)
    ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
    : new Date();
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function formatShortDateEs(dateStr = '') {
  const clean = String(dateStr || '').slice(0, 10);
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return clean || 'Sin fecha';
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return `${days[dt.getUTCDay()]} ${Number(m[3])} ${months[Number(m[2]) - 1]}`;
}

export function createTrainingSessionRecord({
  id = null,
  name = '',
  date = '',
  drillIds = [],
  drillConfigs = {},
  teamId = null,
  team_id = null,
  reusable = true,
  attendance = {},
  completed = false,
} = {}) {
  const today = new Date().toISOString().slice(0, 10);
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? String(date) : today;
  const cleanDrills = (Array.isArray(drillIds) ? drillIds : []).filter((did) =>
    TRAINING_DRILLS.some((d) => d.id === did)
  );
  const resolvedTeamId = teamId || team_id || null;
  const now = new Date().toISOString();
  return {
    id: id || `trsess_${uuidv4().slice(0, 8)}`,
    name: String(name || '').trim() || `Entreno ${formatShortDateEs(cleanDate)}`,
    date: cleanDate,
    weekKey: getIsoWeekKey(cleanDate),
    monthKey: cleanDate.slice(0, 7),
    team_id: resolvedTeamId,
    reusable: reusable !== false,
    drillIds: cleanDrills.length ? cleanDrills : [...DEFAULT_TRAINING_SESSION_IDS],
    drillConfigs: drillConfigs && typeof drillConfigs === 'object' ? { ...drillConfigs } : {},
    attendance: attendance && typeof attendance === 'object' ? { ...attendance } : {},
    completed: Boolean(completed),
    updatedAt: now,
    updated_at: now,
  };
}

export function groupSessionsByPeriod(sessions = [], scope = 'week', refDateStr = '') {
  const list = Array.isArray(sessions) ? [...sessions] : [];
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(refDateStr || ''))
    ? String(refDateStr)
    : new Date().toISOString().slice(0, 10);
  const refWeek = getIsoWeekKey(today);
  const refMonth = today.slice(0, 7);

  const filtered = list.filter((s) => {
    if (!s?.date) return scope === 'all';
    if (scope === 'week') return getIsoWeekKey(s.date) === refWeek;
    if (scope === 'month') return s.date.slice(0, 7) === refMonth;
    return true;
  });

  return filtered.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

export function buildWeeklyTrainingHistory(sessions = [], refDateStr = '') {
  const list = Array.isArray(sessions) ? sessions : [];
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(refDateStr || ''))
    ? String(refDateStr)
    : new Date().toISOString().slice(0, 10);
  const currentWeek = getIsoWeekKey(today);
  const weekMap = new Map();

  for (const s of list) {
    if (!s?.date) continue;
    const wk = getIsoWeekKey(s.date);
    if (!weekMap.has(wk)) {
      weekMap.set(wk, {
        weekKey: wk,
        isCurrentWeek: wk === currentWeek,
        sessions: [],
        drillIds: [],
        drillCounts: {},
      });
    }
    const bucket = weekMap.get(wk);
    bucket.sessions.push(s);
    for (const did of s.drillIds || []) {
      const drill = TRAINING_DRILLS.find((d) => d.id === did);
      if (!drill || drill.isTransition) continue;
      if (!bucket.drillIds.includes(did)) bucket.drillIds.push(did);
      bucket.drillCounts[did] = (bucket.drillCounts[did] || 0) + 1;
    }
  }

  const weeks = [...weekMap.values()].sort((a, b) => b.weekKey.localeCompare(a.weekKey));
  const recentDrillIds = new Set(weekMap.get(currentWeek)?.drillIds || []);
  return { currentWeek, weeks, recentDrillIds };
}

// ======================== v3.1: EXPORTACIÓN DE FICHA DE SESIÓN (TEXTO + PNG + IMPRIMIR) ========================
export function formatTrainingSessionText(session, players = [], notes = []) {
  const drills = (session?.drillIds || [])
    .map((id) => TRAINING_DRILLS.find((d) => d.id === id))
    .filter(Boolean);
  const totalMin = estimateSessionDurationMin(session?.drillIds || []);
  const dateLabel = formatShortDateEs(session?.date || new Date().toISOString().slice(0, 10));
  const title = session?.name || `Sesión ${dateLabel}`;

  const attendance = session?.attendance || {};
  const presentPlayers = (players || []).filter((p) => attendance[p.id] !== false);
  const absentPlayers = (players || []).filter((p) => attendance[p.id] === false);

  const lines = [
    `TERRASSA FC S12C — FICHA DE ENTRENAMIENTO`,
    `Sesión: ${title}`,
    `Fecha: ${session?.date || ''} (${dateLabel}) · Duración total: ${totalMin} min`,
  ];

  if (players?.length) {
    lines.push(
      `Asistencia: ${presentPlayers.length}/${players.length} presentes${absentPlayers.length ? ` (Ausentes: ${absentPlayers.map((p) => p.name).join(', ')})` : ''}`
    );
  }

  lines.push('', 'ESTRUCTURA DE LA SESIÓN:');
  let blockNum = 0;
  let trsNum = 0;
  const materialSet = new Set();

  for (const d of drills) {
    const dur = getDrillDurationMin(d);
    if (d.material) {
      d.material.split('·').forEach((m) => {
        const clean = m.trim();
        if (clean) materialSet.add(clean);
      });
    }
    if (d.isTransition) {
      trsNum += 1;
      lines.push(`  [Transición ${trsNum} · ${dur} min] ${d.code} — ${d.title}`);
      lines.push(`    Material: ${d.material}`);
    } else {
      blockNum += 1;
      const adapt = getDrillAdaptation(d);
      lines.push(`  ${blockNum}. [${d.code} · ${dur} min · ${adapt.difficulty}] ${d.title}`);
      lines.push(`     Series: ${d.series}×${formatTrainingClock(d.workSec)} (descanso ${d.restSec}s) · ${d.playersNeeded}`);
      lines.push(`     Material: ${d.material}`);
    }
  }

  if (materialSet.size) {
    lines.push('', `MATERIAL TOTAL: ${[...materialSet].join(' · ')}`);
  }

  const sessionNotes = (notes || []).filter(
    (n) => !session?.id || n.sessionId === session.id || n.date === session.date
  );
  if (sessionNotes.length) {
    lines.push('', 'NOTAS POR JUGADOR:');
    for (const n of sessionNotes.slice(0, 12)) {
      const pl = (players || []).find((p) => p.id === n.playerId);
      const who = pl ? `#${pl.dorsal ?? pl.number} ${pl.name}` : 'Jugador';
      lines.push(`  - ${who}${n.drillCode ? ` [${n.drillCode}]` : ''}: ${n.text}`);
    }
  }

  return lines.join('\n');
}

export function buildTrainingSessionPrintHtml(session, players = [], notes = []) {
  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const drills = (session?.drillIds || [])
    .map((id) => TRAINING_DRILLS.find((d) => d.id === id))
    .filter(Boolean);
  const totalMin = estimateSessionDurationMin(session?.drillIds || []);
  const dateLabel = formatShortDateEs(session?.date || '');
  const attendance = session?.attendance || {};
  const presentCount = (players || []).filter((p) => attendance[p.id] !== false).length;

  let blockNum = 0;
  const rowsHtml = drills
    .map((d) => {
      const dur = getDrillDurationMin(d);
      const adapt = getDrillAdaptation(d);
      if (d.isTransition) {
        return `<tr class="trs"><td>5m TRANSICIÓN</td><td><strong>${esc(d.code)}</strong> — ${esc(d.title)}</td><td>${dur} min</td><td>${esc(d.material)}</td></tr>`;
      }
      blockNum += 1;
      return `<tr><td>Bloque ${blockNum}</td><td><strong>${esc(d.code)}</strong> — ${esc(d.title)}<div class="sub">${esc(d.objective)} · <em>${esc(adapt.difficulty)}</em></div></td><td>${dur} min<div class="sub">${d.series}×${formatTrainingClock(d.workSec)}</div></td><td>${esc(d.material)}</td></tr>`;
    })
    .join('');

  const sessionNotes = (notes || []).filter(
    (n) => !session?.id || n.sessionId === session.id || n.date === session.date
  );
  const notesHtml = sessionNotes.length
    ? `<h2>Notas de jugadores</h2><ul>${sessionNotes
        .map((n) => {
          const pl = (players || []).find((p) => p.id === n.playerId);
          return `<li><strong>${esc(pl ? pl.name : 'Jugador')}</strong>${n.drillCode ? ` (${esc(n.drillCode)})` : ''}: ${esc(n.text)}</li>`;
        })
        .join('')}</ul>`
    : '';

  return `<!doctype html><html lang="es"><head><meta charset="utf-8"/><title>${esc(session?.name || 'Sesión de entrenamiento')}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 22px; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  .meta { color: #334155; font-size: 13px; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
  th { background: #0f172a; color: #fff; }
  tr.trs td { background: #ecfeff; color: #0f766e; font-weight: 600; }
  .sub { font-size: 11px; color: #475569; margin-top: 2px; }
  h2 { font-size: 15px; margin-top: 18px; }
  @media print { body { margin: 10px; } }
</style></head><body>
  <h1>Terrassa FC S12C · ${esc(session?.name || 'Sesión de Entrenamiento')}</h1>
  <div class="meta">Fecha: <strong>${esc(session?.date || '')} (${esc(dateLabel)})</strong> · Tiempo total: <strong>${totalMin} min</strong>${players?.length ? ` · Asistencia: <strong>${presentCount}/${players.length}</strong>` : ''}</div>
  <table><thead><tr><th>Orden</th><th>Ejercicio</th><th>Duración</th><th>Material</th></tr></thead><tbody>${rowsHtml}</tbody></table>
  ${notesHtml}
</body></html>`;
}

export async function exportTrainingSessionToPNG(session, players = [], notes = []) {
  if (typeof document === 'undefined') return { ok: false, filename: '' };
  const drills = (session?.drillIds || [])
    .map((id) => TRAINING_DRILLS.find((d) => d.id === id))
    .filter(Boolean);
  const totalMin = estimateSessionDurationMin(session?.drillIds || []);
  const dateStr = session?.date || new Date().toISOString().slice(0, 10);
  const dateLabel = formatShortDateEs(dateStr);
  const title = session?.name || `Sesión ${dateLabel}`;

  const W = 1080;
  const pad = 34;
  const headerH = 128;
  const rowH = 88;
  const trsH = 58;
  const contentH = drills.reduce((acc, d) => acc + (d.isTransition ? trsH : rowH) + 10, 0);
  const footerH = 86;
  const H = Math.max(520, headerH + contentH + footerH + pad * 2);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { ok: false, filename: '' };

  // Fondo oscuro limpio de alta legibilidad
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, W, H);

  // Cabecera
  ctx.fillStyle = '#111c33';
  ctx.fillRect(pad, pad, W - pad * 2, headerH - 12);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, W - pad * 2, headerH - 12);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '800 15px sans-serif';
  ctx.fillText('FUNDACIÓ TERRASSA FC 1906 C · S12 F7 · FICHA DE ENTRENAMIENTO', pad + 20, pad + 32);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px sans-serif';
  ctx.fillText(title, pad + 20, pad + 68, W - pad * 2 - 220);

  const attendance = session?.attendance || {};
  const presentCount = (players || []).filter((p) => attendance[p.id] !== false).length;
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 16px sans-serif';
  ctx.fillText(
    `Fecha: ${dateStr} (${dateLabel})${players?.length ? `  ·  Asistencia: ${presentCount}/${players.length}` : ''}`,
    pad + 20,
    pad + 98
  );

  // Pastilla de duración total
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(W - pad - 170, pad + 28, 150, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${totalMin} MIN`, W - pad - 95, pad + 64);
  ctx.textAlign = 'left';

  // Bloques
  let y = pad + headerH + 6;
  let blockNum = 0;
  for (const d of drills) {
    const dur = getDrillDurationMin(d);
    const h = d.isTransition ? trsH : rowH;
    const catMeta = getTrainingCategoryMeta(d.category);
    ctx.fillStyle = d.isTransition ? 'rgba(20, 184, 166, 0.16)' : '#132038';
    ctx.fillRect(pad, y, W - pad * 2, h);
    ctx.fillStyle = catMeta?.color || '#38bdf8';
    ctx.fillRect(pad, y, 7, h);

    if (d.isTransition) {
      ctx.fillStyle = '#5eead4';
      ctx.font = '800 15px sans-serif';
      ctx.fillText(`5M TRANSICIÓN · ${d.code} · ${d.title}`, pad + 22, y + 24, W - pad * 2 - 140);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 13px sans-serif';
      ctx.fillText(`Material: ${d.material}`, pad + 22, y + 45, W - pad * 2 - 140);
    } else {
      blockNum += 1;
      const adapt = getDrillAdaptation(d);
      ctx.fillStyle = catMeta?.color || '#93c5fd';
      ctx.font = '800 14px sans-serif';
      ctx.fillText(`BLOQUE ${blockNum} · ${d.code} · ${adapt.difficulty.toUpperCase()} · ${d.series}×${formatTrainingClock(d.workSec)} (desc. ${d.restSec}s)`, pad + 22, y + 24);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 20px sans-serif';
      ctx.fillText(d.title, pad + 22, y + 51, W - pad * 2 - 140);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 13.5px sans-serif';
      ctx.fillText(`Material: ${d.material}  ·  ${d.playersNeeded}`, pad + 22, y + 74, W - pad * 2 - 140);
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 18px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${dur} min`, W - pad - 20, y + h / 2 + 6);
    ctx.textAlign = 'left';

    y += h + 10;
  }

  // Pie
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 13px sans-serif';
  const sessionNotesCount = (notes || []).filter(
    (n) => !session?.id || n.sessionId === session.id || n.date === session.date
  ).length;
  ctx.fillText(
    `Terrassa F7 Pro v3.1 · 100% offline${sessionNotesCount ? ` · ${sessionNotesCount} nota(s) registradas` : ''}`,
    pad,
    H - pad - 14
  );

  const safeSlug = normSearch(title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 36) || 'sesion';
  const filename = `terrassa-entreno-${dateStr}-${safeSlug}.png`;

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return { ok: false, filename };

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { ok: true, blob, filename };
}

