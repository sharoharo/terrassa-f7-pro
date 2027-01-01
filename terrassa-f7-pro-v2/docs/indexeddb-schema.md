# Esquema de IndexedDB — Terrassa F7 Pro v2 (`v4.1`)

- **Base de datos:** `terrassa_f7_pro_v2_db`
- **Versión:** `4` (`DB_VERSION = 4` en [`storageAdapter.js`](../src/services/storageAdapter.js))
- **Respaldo offline (`localStorage` fallback):**
  - `terrassa_f7_pro_v2_idb_fallback` (`teams`, `matches`, `players`, `matchTelemetry`, `playbook`, `trainingTemplates`, `meta`)
  - `terrassa_f7_pro_v2_training_fallback` (estado vivo de pizarra, asistencia y notas de entrenamiento, 100 % aislado de partidos)

---

## Object Stores e Índices

| Object Store | `keyPath` | Índices | Aislamiento / Propósito |
|---|---|---|---|
| `teams` | `id` | — | Equipos registrados con su plantilla completa (jugadores, alias, posiciones principales, secundarias ordenadas y habilidades 1–5). |
| `matches` | `id` | `by_team_id` (`team_id`, `unique: false`) | Partidos guardados, estrictamente aislados por `team_id`. |
| `trainingTemplates` | `id` | — | Plantillas y sesiones de entrenamiento reutilizables, adaptables a cualquier equipo mediante `resolveTrainingForTeam` sin mutar la plantilla base. |
| `training` | `key` | — | Estado vivo del ejecutor de entreno (`trainingBoardState`, `trainingSessionIds`, `trainingVoiceEnabled`, `trainingAttendance`, `trainingPlayerNotes`, `trainingSavedSessions`, `trainingActiveSessionId`). Nunca escribe en `matches`. |
| `players` | `id` | — | Espejo retrocompatible de la plantilla del equipo activo (nunca se borra al reiniciar un partido). |
| `matchTelemetry` | `id` | — | Eventos de telemetría táctica y de voz vinculados por `matchId`. |
| `playbook` | `id` | — | Biblioteca conceptual de jugadas multi-paso (26 semillas + personalizadas). |
| `meta` | `key` | — | Metadatos de navegación y preferencias globales. |

---

## Estructura de Entidades Principales

### 1. `teams` (`keyPath: 'id'`)
```json
{
  "id": "team_terrassa_f7_001",
  "team_id": "team_terrassa_f7_001",
  "name": "Terrassa FC S12C",
  "shortName": "TERRASSA",
  "season": "T26-27",
  "category": "S12 F7",
  "color": "#d91b24",
  "defaultFormation": "3-3",
  "players": [
    {
      "id": "p_pepe",
      "team_id": "team_terrassa_f7_001",
      "name": "Christian",
      "fullName": "Christian Magalhaes de Oliveira",
      "aliases": ["pepe", "cristian"],
      "dorsal": 3,
      "number": 3,
      "primaryPos": "ED",
      "primarySlot": "ED",
      "secondaryPos": ["DD"],
      "isGK": false,
      "available": true,
      "status": "available",
      "userEdited": false,
      "skills": {
        "ritmo": 5,
        "gol": 2,
        "defensa": 5,
        "pase": 4,
        "unoVsUno": 3,
        "balonParado": 3
      },
      "traits": { "...": "..." },
      "updated_at": "2027-01-01T00:00:00.000Z"
    }
  ],
  "created_at": "2027-01-01T00:00:00.000Z",
  "updated_at": "2027-01-01T00:00:00.000Z"
}
```

### 2. `matches` (`keyPath: 'id'`, índice `by_team_id` sobre `team_id`)
```json
{
  "id": "<uuid>",
  "team_id": "team_terrassa_f7_001",
  "name": "TERRASSA vs MIRASOL",
  "homeName": "TERRASSA",
  "homeColor": "#d91b24",
  "date": "2027-01-10",
  "formatPresetId": "liga_f7",
  "competition": "Liga F7",
  "periodCount": 4,
  "periodDurationSec": 900,
  "isTestMatch": false,
  "score": { "team": 0, "rival": 0, "events": [] },
  "clock": { "period": 1, "elapsedSec": 0, "running": false, "lastTickAt": null },
  "rival": { "name": "MIRASOL", "color": "#0ea5e9", "formation": "2-3-1", "style": {}, "threats": [], "notes": "" },
  "players": [ "...snapshot de convocatoria del partido..." ],
  "parts": { "part1": {}, "part2": {}, "part3": {}, "part4": {} },
  "keyEvents": [],
  "updated_at": "2027-01-10T10:00:00.000Z"
}
```

### 3. `trainingTemplates` (`keyPath: 'id'`)
```json
{
  "id": "trsess_a1b2c3d4",
  "name": "Sesión Salida + Transiciones",
  "date": "2027-01-12",
  "team_id": "team_terrassa_f7_001",
  "reusable": true,
  "drillIds": ["drill_ron_4v2", "trs_vel_reaccion", "drill_sal_4v3"],
  "drillConfigs": {
    "drill_sal_4v3": { "series": 3, "workSec": 240, "restSec": 60 }
  },
  "attendance": {},
  "completed": false,
  "updated_at": "2027-01-12T18:00:00.000Z"
}
```

### 4. Claves relevantes en `meta` (`keyPath: 'key'`)
- `activeTeamId`: `string | null` — ID del equipo activo seleccionado.
- `teamsClearedByUser`: `boolean` — si es `true` y `teams` está vacío, evita resembrar automáticamente y abre la pantalla **Crear equipo**.
- `activeMatchId`: `string` — último partido activo global (retrocompatibilidad).
- `activeMatchByTeam`: `{ [teamId]: matchId }` — último partido activo por cada equipo.
- `playersCatalogVersion`: versión de migración oficial (`terrassa-s12c-official-2026-v2.24`).
- `showLaunchPickerPref`: `boolean` — mostrar Selector de equipo al arrancar (salvo si el reloj de partido está en marcha).
- `voicePrefs`, `uxPrefs`, `matchHistory`, `supabaseConfig`.

---

## Reglas de Siembra y Migración (`v3 → v4`)

1. **Actualización no destructiva (`onupgradeneeded`):** crea `teams`, `trainingTemplates` y el índice `by_team_id` en `matches` conservando todos los datos existentes.
2. **Primer arranque sin equipos (`teams.length === 0 && !teamsClearedByUser`):** siembra automáticamente **Terrassa FC S12C (T26-27)** (`id: 'team_terrassa_f7_001'`), reutilizando y migrando cualquier registro previo del store `players` para no perder ediciones manuales.
3. **Borrado total de equipos por el usuario:** al eliminar el último equipo se guarda `meta.teamsClearedByUser = true`, se borran sus partidos y se navega directamente a **Crear equipo** (`navStage = 'team-editor'`, `required: true`), manteniéndose así tras recargar hasta que el usuario cree un nuevo equipo (o pulse la acción explícita de cargar la plantilla oficial).
4. **Aislamiento de persistencia:** ejecutar entrenos o editar conos/zonas/trazos en modo Entreno escribe exclusivamente en `training` / `trainingTemplates` y **nunca** modifica `matches` ni `matchTelemetry`.
