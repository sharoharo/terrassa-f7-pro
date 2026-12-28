# Manual de Análisis y Algoritmos — Terrassa F7 Pro v2.6

Este manual explica de forma transparente **todos los análisis automáticos** que realiza Terrassa F7 Pro y las **fórmulas, pesos, prioridades y reglas exactas** que usan sus motores para generar cada respuesta. **No hay cajas negras ni IA remota:** el 100 % de la lógica es determinista y se ejecuta en local (offline) dentro del dispositivo.

---

## 1. Motor de Alineaciones y Relevos (`src/engines/lineupEngine.js`)

Se usa al **autogenerar Partes 1–4** y al **sugerir un relevo en 1 toque** tras una **tarjeta azul** o **lesión**.

### 1.1 Jugadores elegibles (`isPlayerSelectable`)
Un jugador queda **excluido** si cumple cualquiera de estas condiciones:
- `available === false` (no convocado).
- `status === 'injured'` (lesionado) o `status === 'red_card'` (expulsión roja).
- `status === 'blue_card'` cuando la regla `blueCard.locksRestOfMatch !== false` (por defecto bloquea el resto del partido).

### 1.2 Habilidad clave por posición (`POSITION_KEY_SKILL`)
Cada puesto F7 promedia dos habilidades (escala `1–5`):

| Puesto | Habilidades clave |
|---|---|
| `P` (Portero) | `defensa`, `pase` |
| `C` (Central) | `defensa`, `pase` |
| `DI` / `DD` (Laterales) | `defensa`, `ritmo` |
| `EI` / `ED` (Extremos) | `ritmo`, `unoVsUno` |
| `DC` (Delantero centro) | `gol`, `unoVsUno` |

- **Bonus ABP**: si `balonParado >= 4`, se suma `+0.25` a `keySkill` (con tope `5.0`).
- **Fallback legacy**: si un jugador solo tiene `traits` (`1–10`), se escalan dividiendo por `2`.

### 1.3 Orden estricto de prioridad (desempates en cascada)
Al rellenar cada puesto (en orden `P → C → DC → DI → DD → EI → ED`), los candidatos se ordenan por:

1. **Mínimo de 2 partes (urgencia reglamentaria)**:
   - `need = max(0, minPeriodsPerPlayer - playedCount)`
   - `minTier = 3` si `need >= remainingPeriods` *(urgente: si no juega ahora, incumple mínimo)*
   - `minTier = 2` si `need > 0`
   - `minTier = 0` si ya cumple el mínimo
2. **Posición principal / secundaria (`posRank`)**:
   - `2` = coincide con `primaryPos` (`+14` pts)
   - `1` = está en `secondaryPos[]` (`+7` pts)
   - `0` = polivalente (`+0` pts)
3. **Habilidad clave de la posición (`keySkill`, `1–5`)**.
4. **Puntuación total de desempate (`scorePlayerForSlot`)**:
   ```text
   fairness = max(1, 10 - playedCount × 2.3) + (benchedLast ? 2.8 : 0)
   total    = posBonus + (keySkill × 1.15) + (aptitud_matriz × w_apt) + (fairness × w_fair)
   ```
   *(Pesos por defecto: `w_apt = 0.35`, `w_fair = 0.35`. Si no hay valor en la matriz se asume `9` para pos. 1.ª, `7` para pos. 2.ª y `4` para otra).*

### 1.4 Relevo por Tarjeta Azul / Lesión (`suggestBlueCardReplacement`)
Aplica exactamente la misma jerarquía sobre los jugadores del banquillo (excluyendo al sancionado):
`need (mín. partes)` → `posRank (1.ª > 2.ª > polivalente)` → `keySkill` → `total`.

---

## 2. Motor de Jugadas, Roles y Emparejamiento Rival (`src/engines/playbookEngine.js`)

### 2.1 Adaptación de una jugada a los 7 titulares (`resolvePlayToLineup`)
Cuando cargas o re-adaptas (`↻ Adaptar 7`) cualquier jugada, el algoritmo trabaja en **dos pasadas** y devuelve el motivo (`reason`) de cada decisión:

- **Pasada 1 — Bloqueos manuales (`lockedRoles`, `🔒 Rol`)**:
  - Asigna primero los roles fijados manualmente por el entrenador (`{ [role]: playerId }`) siempre que el jugador esté entre los 7 titulares actuales y no esté ya asignado a otro rol.
  - Marca `reason = "Fijado manual"` y muestra `🔒` en la ficha y en el chip.
  - Si un jugador bloqueado está en el banquillo, lesionado o con tarjeta azul, **emite un aviso** (*«Bloqueo omitido en ABP: … no está en el campo»*) y deja ese rol libre para la Pasada 2 sin romper nunca la jugada.

- **Pasada 2 — Asignación automática por habilidades (`scoreForRole`)**:
  - El **portero natural** (`isGK` o `primaryPos === 'P'`) recibe `+100` en `CIERRE` y `-40` en cualquier otro rol (para evitar que el portero lance córners o remate).
  - Para el resto de roles, se aplica una suma ponderada (`2..10` en base de skills):
    ```text
    score = Σ (skill_i × peso_i × 2) + bonusPos + (matriz[jugador][slot] × 0.15)
    ```
    donde `bonusPos = +1.4` si `primaryPos === slot`, `+0.7` si está en `secondaryPos[]` y `0` en otro caso.

  **Pesos exactos por rol táctico (`ROLE_SKILL_WEIGHTS`):**

  | Rol | Corto | Pesos de habilidades |
  |---|---|---|
  | `CIERRE` | `POR` | `DEF 45%` · `PAS 35%` · `ABP 20%` |
  | `COBERTURA` | `COB` | `DEF 50%` · `RIT 30%` · `PAS 20%` |
  | `LANZADOR_ABP` | `ABP` | `ABP 60%` · `PAS 25%` · `1v1 15%` |
  | `REMATE_1P` | `1P` | `GOL 50%` · `RIT 30%` · `1v1 20%` |
  | `REMATE_2P` | `2P` | `GOL 45%` · `RIT 30%` · `DEF 25%` |
  | `BLOQUEO` | `BLQ` | `DEF 50%` · `GOL 25%` · `PAS 25%` |
  | `APOYO_CORTO` | `APO` | `PAS 50%` · `1v1 30%` · `RIT 20%` |
  | `RECHACE` | `REC` | `GOL 35%` · `PAS 35%` · `DEF 30%` |
  | `SALIDA_BASE` | `SAL` | `PAS 55%` · `DEF 25%` · `1v1 20%` |
  | `RUPTURA` | `RUP` | `RIT 55%` · `1v1 25%` · `GOL 20%` |

  **Orden de asignación de roles:** `CIERRE → LANZADOR_ABP → REMATE_1P → RUPTURA → SALIDA_BASE → REMATE_2P → BLOQUEO → COBERTURA → APOYO_CORTO → RECHACE`.

### 2.2 Ranking de jugadas según el rival (`rankPlaysForRival`)
Cada una de las 12 jugadas semilla incluye `vsFormations[]`, `vsBlocks[]`, `vsTags[]` y `rivalTip`. Al evaluar contra el rival actual:
- `+3.0` pts si `rival.formation` está en `vsFormations` (`vs 2-3-1`, `vs 3-3`, etc.).
- `+2.0` pts si `rival.style.block` está en `vsBlocks` (`bloque alto / medio / bajo`).
- `+1.5` pts por cada etiqueta de peligro rival coincidente (`Velocidad`, `Gol`, `1v1`, `ABP`), con tope `+3.0`.
- `+0.5` pts si la jugada es favorita (`★`) y ya encaja (`score > 0`).
- Una jugada se considera **recomendada contra el rival** si `score >= 3` cuando hay esquema, bloque no medio o etiquetas de peligro (o `score >= 2` en caso contrario).

---

## 3. Motor Estratégico y Análisis Reactivo del Rival (`src/engines/strategyEngine.js`)

### 3.1 Árbol de decisión (`computeStrategyRecommendation`)
Se evalúa en este orden exacto (la primera regla que se cumple determina la recomendación):

| Prioridad | Condición | Sistema | Fase | Confianza | `hasActionableDelta` |
|---|---|---|---|---|---|
| 1 | `objective === 'develop'` | `2-3-1` | `SAL` | `84%` | `true` si hay avisos |
| 2 | `diff <= -2` o `(diff < 0 && (parte >= 4 || goal_diff))` | `2-2-2` | `T-OF` (`REMONTADA`) | `89%` | `true` |
| 3 | `diff >= 2 && parte >= 3 && objective !== 'goal_diff'` | `3-2-1` | `DEF` (`PROTEGER`) | `87%` | `true` |
| 4 | `rival.style.block === 'high'` | `2-3-1` | `SAL` (`VS ALTA`) | `85%` | `activeFormation !== '2-3-1'` |
| 5 | `rival.style.block === 'low'` | `2-3-1` | `ATA` (`VS BAJO`) | `83%` | `activeFormation !== '2-3-1'` |
| 6 | `rival.style.buildUp === 'direct'` | `3-3` | `T-DF` (`2ª JUGADA`) | `80%` | `true` |
| 7 | Contra-esquema (`RIVAL_FORM_COUNTERS`) | ver tabla | ver tabla | `81%` | `activeFormation !== rec` |
| 8 | Resto (`CONTROL`) | `3-3` | `ATA` | `76%` | `true` si `min >= 10` |

**Tabla de contra-esquemas (`RIVAL_FORM_COUNTERS`):**
- Rival **`2-2-2`** → **`2-3-1` `SAL`** (superar sus 2 puntas por dentro y en banda).
- Rival **`2-3-1`** → **`3-2-1` `DEF`** (cerrar su mediapunta y lanzar transiciones).
- Rival **`3-2-1`** → **`3-3` `ATA`** (amplitud máxima y fijación de sus 3 defensas).
- Rival **`3-3`** → **`2-3-1` `ATA`** (superioridad interior entre sus dos líneas de 3).

Además, si hay `threatCount > 0` focos de peligro marcados, antepone el aviso de vigilancia; con `>= 2` peligros marca `hasActionableDelta = true`. Y adjunta las **2 mejores jugadas** devueltas por `rankPlaysForRival`.

### 3.2 Análisis reactivo al cambiar algo del rival (`buildRivalChangeProposal`)
Cada vez que modificas cualquier dato del rival (`esquema`, `bloque`, `salida`, `orientación`, `Peligro`, `etiqueta` o `importar JSON`), `store.triggerRivalAnalysis(changeLabel)`:
1. Limpia los descartes anteriores `rival_change_*` para que el nuevo análisis sea visible al instante.
2. Ejecuta `computeStrategyRecommendation` incluyendo la biblioteca actual.
3. Publica una sugerencia de prioridad **`high`** en **`ASSISTANT`** con botón **`Aplicar <sistema> <fase>`** y botón **`Cargar <jugada>`** (si alguna encaja con el rival).
4. En modo voz `Sí (Todo)` también puede leerla; en `Alertas` queda en espera silenciosa hasta que preguntes **`"¿qué hago?"`**.

---

## 4. Automatizaciones de Partido (`src/services/matchAutomations.js`)

Evalúa en vivo estas reglas puras y las ordena por prioridad (`critical = 3 > high = 2 > soft = 1`):

| Trigger | Prioridad | Condición exacta | Acción sugerida |
|---|---|---|---|
| `period_end` | `critical` | `clock.running && elapsed >= durationSec && !periodEndAnnounced` | Cerrar parte / partido |
| `blue_card` / `injury` | `critical` | Titular en campo con `blue_card`, `injured` o `red_card` | Meter relevo óptimo |
| `rival_change` | `high` | Último cambio del rival (no descartado ni aplicado) | Aplicar sistema + cargar jugada |
| `conceded_streak` | `high` | 2 goles seguidos del rival o `>= 2` recibidos en la parte actual | Aplicar `3-2-1 DEF` |
| `final_window` | `soft` | P1–P3 en marcha y quedan `<= 120 s` (`<= 25 s` en TEST 90 s) | Preparar cambios / revisar mín. 2p |
| `multi_threat` | `soft` | `>= 2` rivales marcados con `Peligro` | Activar `T-DF + Red` |

---

## 5. Telemetría Táctica e Índice IIT (`src/services/tacticalMetrics.js`)

Cada acción de voz o sugerencia guarda un registro en `IndexedDB` (`matchTelemetry`): `{ period, trigger, suggestionId, priority, outcome, voiceLatencyMs, sttConfidence }`.

| Sigla | Significado | Fórmula |
|---|---|---|
| `TRR` | Tasa de respuesta | `(applied + dismissed + undone_4s) / totalSuggestions × 100` |
| `TAR` | Tasa de aceptación | `applied / totalSuggestions × 100` |
| `noiseRate` | Tasa de ruido / descarte | `dismissed / totalSuggestions × 100` |
| `NCR` | Cumplimiento normativo real | `% de convocados elegibles que alcanzan o pueden alcanzar el mín. de 2 partes` |
| `VSR` | Éxito de voz (separado del `IIT`) | `voice_applied / voice_total × 100` |
| `TTD` | Latencia media de voz | media de `voiceLatencyMs` (ms) |
| `IIT` | Índice de Impacto Táctico (`0–100`) | `clamp(0..100, TAR×0.35 + TRR×0.20 + NCR×0.30 + (100-noiseRate)×0.15 - min(20, undone_4s×5))` |

*(Los fallos de captura de voz `VSR` por ruido de grada quedan separados del `IIT` para no hundir el índice táctico).*

**Cooldown adaptativo anti-spam:**
Si en la parte actual hay al menos `2` alertas suaves (`priority: 'soft'`) y **`>= 60%`** han sido descartadas (`dismissed`), el cooldown base de `25 s` sube un **+50%** y se redondea a entero (**`38 s`**). Nunca afecta a alertas `critical`.

---

## 6. Asistente de Voz y Consulta *"¿Qué hago?"* (`voiceCoach.js` + `voiceCommands.js`)

- **Cola de prioridades**: `critical (3) > query (2) > soft (1)`. Las alertas críticas (`period_end`, `blue_card`, `injured`, `red_card`) nunca son tapadas ni sustituidas por `rival_change`.
- **Anti-eco**: mientras habla `speechSynthesis`, se pausa `SpeechRecognition` con `+300 ms` de margen al finalizar.
- **Intención *"¿qué hago?"*** (también *"que me recomiendas"*, *"dame un consejo"*, *"analiza el rival"*):
  1. Prioridad 1: alerta crítica activa (`period_end`, `blue_card`, `injury`, `red_card`).
  2. Prioridad 2: resto de automatizaciones (`conceded_streak`, `rival_change`, `final_window`, `multi_threat`).
  3. Prioridad 3: desajuste táctico concreto (`strategyEngine.hasActionableDelta === true`).
  4. Prioridad 4: aviso corto de control normativo si hay jugadores en riesgo de no cumplir el mínimo de 2 partes en tramos avanzados (`P2+` o imposibilidad matemática).
  5. **Solo responde literalmente `"Nada."`** cuando no hay alertas activas, ni desajustes tácticos, ni riesgos normativos pendientes.
