/**
 * Motor puro de Modo Entrenamiento (24 ejercicios F7 S12C + Transiciones 5 min + Sesiones 75 min)
 * Terrassa F7 Pro v2.30 — 100% offline y aislado de actas oficiales de partido.
 *
 * Estructura real de sesión de 1 h 15 min (75 min):
 *   Bloque 1: Charla + Calentamiento / Juego (12–15 min)
 *   Transición 1 (5 min): Agua + Fuerza / Habilidad / Velocidad (mientras se monta el siguiente)
 *   Bloque 2: Dinámica 1 (12–15 min)
 *   Transición 2 (5 min): Agua + Fuerza / Habilidad / Velocidad
 *   Bloque 3: Dinámica 2 (12–15 min)
 *   Transición 3 (5 min): Agua + Fuerza / Habilidad / Velocidad
 *   Bloque 4: Dinámica 3 (12–15 min)
 *
 * Coordenadas normalizadas en (0..1, 0..1):
 *   x: 0 (portería propia) → 1 (portería rival)
 *   y: 0 (banda izquierda) → 1 (banda derecha)
 */

import { uuidv4 } from '../utils/ids.js';

export const TRAINING_CATEGORIES = [
  { id: 'ALL', label: 'Todos (24)', color: '#94a3b8' },
  { id: 'CAL', label: 'Calentamiento', color: '#22c55e' },
  { id: 'POS', label: 'Posesión / Salida', color: '#38bdf8' },
  { id: 'ATA', label: 'Ataque / Tiro', color: '#f59e0b' },
  { id: 'TRA', label: 'Transiciones', color: '#f97316' },
  { id: 'ABP', label: 'Balón parado', color: '#a855f7' },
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
];

/**
 * Plantillas completas de 1 h 15 min (75 min):
 *   Calentamiento/Juego (12–15m) + 3 Dinámicas (12–15m) intercaladas con 3 Transiciones de 5 min (Agua + F/H/V).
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
];

export const DEFAULT_TRAINING_SESSION_IDS = [...TRAINING_SESSION_TEMPLATES[0].drillIds];

export function getTrainingDrillById(id) {
  return TRAINING_DRILLS.find((d) => d.id === id) || TRAINING_DRILLS[0];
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
 *   1 Calentamiento/Juego + 3 Dinámicas (POS, ATA, TRA/ABP) intercaladas con 3 Transiciones de 5 min.
 */
export function generateBalancedSession75(seedIndex = 0) {
  const pick = (arr, offset = 0) => arr[(Math.abs(Number(seedIndex) || 0) + offset) % arr.length];
  const cal = TRAINING_DRILLS.filter((d) => d.category === 'CAL');
  const pos = TRAINING_DRILLS.filter((d) => d.category === 'POS');
  const ata = TRAINING_DRILLS.filter((d) => d.category === 'ATA');
  const end = TRAINING_DRILLS.filter((d) => d.category === 'TRA' || d.category === 'ABP');
  const trsVel = TRAINING_DRILLS.filter((d) => d.code.startsWith('5M-VEL'));
  const trsHab = TRAINING_DRILLS.filter((d) => d.code.startsWith('5M-HAB'));
  const trsFue = TRAINING_DRILLS.filter((d) => d.code.startsWith('5M-FUE'));

  return [
    pick(cal, 0).id,
    pick(trsVel, 0).id,
    pick(pos, 1).id,
    pick(trsHab, 0).id,
    pick(ata, 2).id,
    pick(trsFue, 1).id,
    pick(end, 1).id,
  ];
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
