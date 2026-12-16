"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  TASK_CLOSED_STATUSES,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
} from "@/domain/constants";

export type Map3DTask = {
  id: string;
  title: string;
  detail: string;
  status: string;
  responsible: string;
  isFocus: boolean;
  sortOrder: number;
  startedAt: string | Date | null;
  finishedAt: string | Date | null;
};

export type Map3DChecklist = {
  id: string;
  name: string;
  tasks: Map3DTask[];
};

export type Map3DGroup = {
  id: string;
  name: string;
  checklists: Map3DChecklist[];
};

export type Map3DProject = {
  id: string;
  name: string;
  description: string;
  status: string;
  groups: Map3DGroup[];
};

export type Map3DDep = {
  taskId: string;
  dependsOnTaskId: string;
};

type Props = {
  projects: Map3DProject[];
  deps: Map3DDep[];
};

type Selection = {
  projectId: string | null;
  groupId: string | null;
  checklistId: string | null;
  taskId: string | null;
};

const CLOSED = TASK_CLOSED_STATUSES;

const STATUS_COLORS: Record<string, string> = {
  pendiente: "#b9b2a4",
  en_desarrollo: "#37655a",
  delegado: "#5d8f84",
  en_espera: "#96691c",
  bloqueado: "#a8402f",
  en_revision: "#c29a4a",
  finalizado: "#4a7345",
  cancelado: "#8a9490",
};

const PROJECT_STATE_COLORS: Record<string, string> = {
  done: "#4a7345",
  active: "#2f6fa8",
  attention: "#c9972b",
  critical: "#a8402f",
  none: "#8a9490",
};

const PROJECT_STATE_LABELS: Record<string, string> = {
  done: "Completado",
  active: "En ejecución",
  attention: "Atención requerida",
  critical: "Bloqueado o crítico",
  none: "Sin iniciar o sin información",
};

/** Altura de la celda según avance: cerrada = completa, pendiente = baja. */
const TASK_HEIGHT: Record<string, number> = {
  pendiente: 0.18,
  en_desarrollo: 0.62,
  delegado: 0.55,
  en_espera: 0.3,
  bloqueado: 0.25,
  en_revision: 0.78,
  finalizado: 1,
  cancelado: 0.06,
};

const CELL_SIZE = 0.5;
const PITCH = 0.62;
const ROW_PITCH = 0.95;
const GROUP_GAP = 2;
const PAD = 0.35;
const BASE_H = 0.16;
const GROUP_H = 0.14;
const GROUP_TOP = BASE_H + GROUP_H;
const CELL_H = 1.35;
const BASE_MIN_W = 3.2;

function stateOf(statuses: string[]): string {
  if (statuses.length === 0) return "none";
  if (statuses.some((s) => s === "bloqueado")) return "critical";
  if (statuses.some((s) => s === "en_espera" || s === "en_revision"))
    return "attention";
  if (statuses.every((s) => CLOSED.includes(s))) return "done";
  if (statuses.some((s) => s === "en_desarrollo" || s === "delegado"))
    return "active";
  return "none";
}

function projectTasks(project: Map3DProject): Map3DTask[] {
  return project.groups.flatMap((g) =>
    g.checklists.flatMap((c) => c.tasks)
  );
}

function progressOf(tasks: Map3DTask[]) {
  const total = tasks.length;
  const closed = tasks.filter((t) => CLOSED.includes(t.status)).length;
  return { total, closed, pct: total ? Math.round((closed / total) * 100) : 0 };
}

function countByStatus(tasks: Map3DTask[]) {
  const counts: Record<string, number> = {};
  for (const t of tasks) counts[t.status] = (counts[t.status] ?? 0) + 1;
  return counts;
}

function fmtDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

type CellLayout = {
  task: Map3DTask;
  groupId: string;
  checklistId: string;
  checklistName: string;
  x: number;
  z: number;
  baseY: number;
  height: number;
};

type RowLayout = {
  checklist: Map3DChecklist;
  z: number;
  startX: number;
};

type BlockLayout = {
  group: Map3DGroup;
  x: number;
  z: number;
  minX: number;
  maxX: number;
  width: number;
  depth: number;
  rows: RowLayout[];
  state: string;
};

type ProjectBoard = {
  blocks: BlockLayout[];
  cells: CellLayout[];
  width: number;
  depth: number;
};

function buildBoard(project: Map3DProject): ProjectBoard {
  const meta = project.groups.map((group) => {
    const maxTasks = Math.max(1, ...group.checklists.map((c) => c.tasks.length));
    const width = maxTasks * PITCH + PAD * 2;
    const depth = Math.max(1, group.checklists.length) * ROW_PITCH + 0.56;
    return { group, width, depth };
  });
  const totalW = Math.max(
    BASE_MIN_W,
    meta.reduce((sum, b) => sum + b.width, 0) +
      GROUP_GAP * Math.max(0, meta.length - 1)
  );
  const maxDepth = Math.max(3, ...meta.map((b) => b.depth));
  let cursor = -totalW / 2;
  const blocks: BlockLayout[] = [];
  const cells: CellLayout[] = [];

  for (const item of meta) {
    const { group, width, depth } = item;
    const minX = cursor;
    const maxX = cursor + width;
    const nR = group.checklists.length;
    const rows: RowLayout[] = [];
    const statuses: string[] = [];

    group.checklists.forEach((checklist, ci) => {
      const z = (ci - (nR - 1) / 2) * ROW_PITCH;
      const startX = minX + PAD + PITCH / 2;
      rows.push({ checklist, z, startX });
      checklist.tasks.forEach((task, ti) => {
        statuses.push(task.status);
        cells.push({
          task,
          groupId: group.id,
          checklistId: checklist.id,
          checklistName: checklist.name,
          x: startX + ti * PITCH,
          z,
          baseY: GROUP_TOP,
          height: CELL_H * (TASK_HEIGHT[task.status] ?? 0.2),
        });
      });
    });

    blocks.push({
      group,
      x: (minX + maxX) / 2,
      z: 0,
      minX,
      maxX,
      width,
      depth,
      rows,
      state: stateOf(statuses),
    });
    cursor = maxX + GROUP_GAP;
  }

  return { blocks, cells, width: totalW, depth: maxDepth };
}

type View = {
  key: string;
  pos: [number, number, number];
  target: [number, number, number];
};

function CameraRig({
  view,
  controlsRef,
}: {
  view: View;
  controlsRef: React.MutableRefObject<any>;
}) {
  const camera = useThree((state) => state.camera);
  const goalPos = useRef(new THREE.Vector3(...view.pos));
  const goalTarget = useRef(new THREE.Vector3(...view.target));
  const active = useRef(false);

  useEffect(() => {
    goalPos.current.set(...view.pos);
    goalTarget.current.set(...view.target);
    active.current = true;
    // Solo cuando cambia la vista objetivo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.key]);

  useFrame((_, delta) => {
    if (!active.current) return;
    const k = 1 - Math.exp(-delta * 5);
    camera.position.lerp(goalPos.current, k);
    const controls = controlsRef.current;
    if (controls) {
      controls.target.lerp(goalTarget.current, k);
      controls.update();
    }
    const dp = camera.position.distanceTo(goalPos.current);
    const dt = controls ? controls.target.distanceTo(goalTarget.current) : 0;
    if (dp < 0.03 && dt < 0.03) active.current = false;
  });

  return null;
}

function Legend3D() {
  return (
    <div className="tm3-legend" aria-label="Leyenda del mapa 3D">
      <div className="tm3-legend-block">
        <span className="tm3-legend-title">Color de plataforma: proyecto</span>
        <ul className="tm3-legend-items">
          {(["done", "active", "attention", "critical", "none"] as const).map(
            (state) => (
              <li key={state}>
                <span
                  className="tm3-swatch"
                  style={{ background: PROJECT_STATE_COLORS[state] }}
                />
                {PROJECT_STATE_LABELS[state]}
              </li>
            )
          )}
        </ul>
      </div>

      <div className="tm3-legend-block">
        <span className="tm3-legend-title">Color de celda: tarea</span>
        <ul className="tm3-legend-items">
          {TASK_STATUSES.map((status) => (
            <li key={status}>
              <span
                className="tm3-swatch"
                style={{ background: STATUS_COLORS[status] }}
              />
              {TASK_STATUS_LABELS[status]}
            </li>
          ))}
        </ul>
      </div>

      <div className="tm3-legend-block">
        <span className="tm3-legend-title">Figuras</span>
        <ul className="tm3-legend-items">
          <li>
            <span className="tm3-fig tm3-fig-platform" />
            Proyecto: plataforma (tamaño = n.º de tareas)
          </li>
          <li>
            <span className="tm3-fig tm3-fig-bar" />
            Barra segmentada: distribución de estados
          </li>
          <li>
            <span className="tm3-fig tm3-fig-block" />
            Grupo: bloque (eje X)
          </li>
          <li>
            <span className="tm3-fig tm3-fig-row" />
            Checklist: fila (eje Z)
          </li>
          <li>
            <span className="tm3-fig tm3-fig-col" />
            Tarea: celda (altura = avance)
          </li>
          <li>
            <span className="tm3-fig tm3-fig-line" />
            Ruta de la tarea a sus ancestros
          </li>
          <li>
            <span className="tm3-fig tm3-fig-sel" />
            Selección
          </li>
        </ul>
      </div>
    </div>
  );
}

function Progress({ tasks }: { tasks: Map3DTask[] }) {
  const { total, closed, pct } = progressOf(tasks);
  return (
    <div className="tm3-progress">
      <div className="tm3-progress-head">
        <span>Avance</span>
        <b>{pct}%</b>
      </div>
      <div className="tm3-progress-track">
        <div className="tm3-progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="tm3-progress-note">
        {closed} de {total} tareas cerradas
      </div>
    </div>
  );
}

function StatusBreakdown({ tasks }: { tasks: Map3DTask[] }) {
  const counts = countByStatus(tasks);
  const present = TASK_STATUSES.filter((s) => counts[s]);
  if (present.length === 0) {
    return <p className="tm3-note">Sin tareas.</p>;
  }
  return (
    <ul className="tm3-dist">
      {present.map((status) => (
        <li key={status}>
          <span
            className="tm3-swatch"
            style={{ background: STATUS_COLORS[status] }}
          />
          <span>{TASK_STATUS_LABELS[status]}</span>
          <b>{counts[status]}</b>
        </li>
      ))}
    </ul>
  );
}

/** Vista 3D de islas: proyectos, grupos, checklists y tareas. */
export function TaskMap3D({ projects, deps }: Props) {
  const [selection, setSelection] = useState<Selection>({
    projectId: null,
    groupId: null,
    checklistId: null,
    taskId: null,
  });
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [respFilter, setRespFilter] = useState("");
  const [hideClosed, setHideClosed] = useState(false);
  const [highlightIssues, setHighlightIssues] = useState(false);
  const [viewTick, setViewTick] = useState(0);
  const [hover, setHover] = useState<{ title: string; lines: string[] } | null>(
    null
  );

  const controlsRef = useRef<any>(null);
  const mouseRef = useRef({ x: 0, y: 0 });
  const tipRef = useRef<HTMLDivElement>(null);

  const { taskById, pendingDepTaskIds, responsibles, hasEmptyResponsible } =
    useMemo(() => {
      const all = new Map<string, Map3DTask>();
      for (const project of projects) {
        for (const group of project.groups) {
          for (const checklist of group.checklists) {
            for (const task of checklist.tasks) all.set(task.id, task);
          }
        }
      }
      const pending = new Set<string>();
      for (const dep of deps) {
        const target = all.get(dep.dependsOnTaskId);
        if (!target || !CLOSED.includes(target.status)) pending.add(dep.taskId);
      }
      const names = new Set<string>();
      let empty = false;
      for (const task of all.values()) {
        if (task.responsible.trim()) names.add(task.responsible.trim());
        else empty = true;
      }
      return {
        taskById: all,
        pendingDepTaskIds: pending,
        responsibles: Array.from(names).sort((a, b) => a.localeCompare(b)),
        hasEmptyResponsible: empty,
      };
    }, [projects, deps]);

  const visibleTaskIds = useMemo(() => {
    const set = new Set<string>();
    const q = query.trim().toLowerCase();
    for (const [id, task] of taskById) {
      if (hideClosed && CLOSED.includes(task.status)) continue;
      if (statusFilter && task.status !== statusFilter) continue;
      if (respFilter === "__none__") {
        if (task.responsible.trim() !== "") continue;
      } else if (respFilter && task.responsible.trim() !== respFilter) {
        continue;
      }
      if (q && !task.title.toLowerCase().includes(q)) continue;
      set.add(id);
    }
    return set;
  }, [taskById, query, statusFilter, respFilter, hideClosed]);

  const platforms = useMemo(() => {
    const items = projects.map((project) => {
      const tasks = projectTasks(project);
      const total = tasks.length;
      const width = Math.min(5.4, 1.8 + Math.sqrt(total) * 0.72);
      const depth = width * 0.7;
      const counts = countByStatus(tasks);
      const prog = progressOf(tasks);
      return {
        project,
        total,
        width,
        depth,
        counts,
        closed: prog.closed,
        pct: prog.pct,
        state: stateOf(tasks.map((t) => t.status)),
      };
    });
    const cols = Math.max(1, Math.ceil(Math.sqrt(items.length)));
    const rows = Math.max(1, Math.ceil(items.length / cols));
    const maxW = Math.max(3, ...items.map((i) => i.width));
    const maxD = Math.max(2.2, ...items.map((i) => i.depth));
    const cellW = maxW + 1.8;
    const cellD = maxD + 1.8;
    const placed = items.map((item, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      return {
        ...item,
        x: (col - (cols - 1) / 2) * cellW,
        z: (row - (rows - 1) / 2) * cellD,
      };
    });
    return { items: placed, width: cols * cellW, depth: rows * cellD };
  }, [projects]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selection.projectId) ?? null,
    [projects, selection.projectId]
  );
  const selectedGroup = useMemo(
    () =>
      selectedProject?.groups.find((g) => g.id === selection.groupId) ?? null,
    [selectedProject, selection.groupId]
  );
  const selectedChecklist = useMemo(
    () =>
      selectedGroup?.checklists.find((c) => c.id === selection.checklistId) ??
      null,
    [selectedGroup, selection.checklistId]
  );
  const selectedTask = useMemo(
    () =>
      selectedChecklist?.tasks.find((t) => t.id === selection.taskId) ?? null,
    [selectedChecklist, selection.taskId]
  );

  const board = useMemo(
    () => (selectedProject ? buildBoard(selectedProject) : null),
    [selectedProject]
  );

  const totalChecklists = useMemo(
    () =>
      selectedProject?.groups.reduce(
        (sum, g) => sum + g.checklists.length,
        0
      ) ?? 0,
    [selectedProject]
  );

  const ancestorLine = useMemo(() => {
    if (!selectedTask || !board) return null;
    if (!visibleTaskIds.has(selectedTask.id)) return null;
    const cell = board.cells.find((c) => c.task.id === selectedTask.id);
    if (!cell) return null;
    const block = board.blocks.find((b) => b.group.id === cell.groupId);
    const row = block?.rows.find((r) => r.checklist.id === cell.checklistId);
    if (!block || !row) return null;
    const points: [number, number, number][] = [
      [cell.x, GROUP_TOP + cell.height + 0.06, cell.z],
      [row.startX - PITCH / 2 + 0.04, GROUP_TOP + 0.05, cell.z],
      [block.x, GROUP_TOP + 0.05, 0],
      [0, BASE_H + 0.12, 0],
    ];
    return { points };
  }, [selectedTask, board, visibleTaskIds]);

  const view = useMemo<View>(() => {
    if (selection.projectId && board) {
      if (selection.groupId) {
        const block = board.blocks.find(
          (b) => b.group.id === selection.groupId
        );
        if (block) {
          const r = Math.max(block.width, block.depth);
          return {
            key: `g-${block.group.id}-${viewTick}`,
            pos: [block.x + r * 0.25, r * 0.95 + 2.2, r * 0.95 + 2.4],
            target: [block.x, 0.5, 0],
          };
        }
      }
      const r = Math.max(board.width, board.depth) * 0.62;
      return {
        key: `p-${selection.projectId}-${viewTick}`,
        pos: [r * 0.15, r * 1.15 + 2.6, r * 1.15 + 2.8],
        target: [0, 0.4, 0],
      };
    }
    const r = Math.max(platforms.width, platforms.depth) * 0.55;
    return {
      key: `global-${viewTick}`,
      pos: [0, Math.max(6, r * 1.0) + 3.5, Math.max(8, r * 1.15) + 4],
      target: [0, 0, 0],
    };
  }, [
    selection.projectId,
    selection.groupId,
    board,
    platforms.width,
    platforms.depth,
    viewTick,
  ]);

  function enterProject(projectId: string) {
    setHover(null);
    setSelection({
      projectId,
      groupId: null,
      checklistId: null,
      taskId: null,
    });
  }

  function goUp() {
    setHover(null);
    setSelection((s) => {
      if (!s.projectId) return s;
      if (s.taskId) return { ...s, taskId: null, checklistId: null };
      if (s.groupId) return { ...s, groupId: null };
      return {
        projectId: null,
        groupId: null,
        checklistId: null,
        taskId: null,
      };
    });
  }

  function handleMove(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    const el = tipRef.current;
    if (el) {
      el.style.left = `${mouseRef.current.x + 14}px`;
      el.style.top = `${mouseRef.current.y + 14}px`;
    }
  }

  function isIssueTask(task: Map3DTask) {
    if (CLOSED.includes(task.status)) return false;
    return (
      task.status === "bloqueado" ||
      task.status === "en_espera" ||
      pendingDepTaskIds.has(task.id)
    );
  }

  const depItems = useMemo(() => {
    if (!selectedTask) return { dependsOn: [], blocks: [] };
    const dependsOn = deps
      .filter((d) => d.taskId === selectedTask.id)
      .map((d) => taskById.get(d.dependsOnTaskId))
      .filter((t): t is Map3DTask => Boolean(t));
    const blocks = deps
      .filter((d) => d.dependsOnTaskId === selectedTask.id)
      .map((d) => taskById.get(d.taskId))
      .filter((t): t is Map3DTask => Boolean(t));
    return { dependsOn, blocks };
  }, [deps, selectedTask, taskById]);

  const groupChecklistNames = selectedGroup?.checklists ?? [];
  const filtered = Boolean(
    query.trim() || statusFilter || respFilter || hideClosed
  );

  const panelTitle = selectedTask
    ? "Tarea"
    : selectedGroup
      ? "Grupo"
      : selectedProject
        ? "Proyecto"
        : "Proyectos";

  return (
    <div className="taskmap3d-host">
      <div className="tm3-toolbar">
        <label className="tm3-filter tm3-filter-search">
          <span>Buscar tarea</span>
          <input
            className="input input-sm"
            type="search"
            placeholder="Título de la tarea…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>

        <label className="tm3-filter">
          <span>Estado</span>
          <select
            className="input input-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">Todos</option>
            {TASK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {TASK_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>

        <label className="tm3-filter">
          <span>Responsable</span>
          <select
            className="input input-sm"
            value={respFilter}
            onChange={(e) => setRespFilter(e.target.value)}
          >
            <option value="">Todos</option>
            {responsibles.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            {hasEmptyResponsible ? (
              <option value="__none__">Sin responsable</option>
            ) : null}
          </select>
        </label>

        <label className="tm3-check">
          <input
            type="checkbox"
            checked={hideClosed}
            onChange={(e) => setHideClosed(e.target.checked)}
          />
          Ocultar completadas
        </label>

        <label
          className="tm3-check"
          title="Bloqueadas: estado Bloqueado. Atrasadas: en espera o con una dependencia sin cerrar."
        >
          <input
            type="checkbox"
            checked={highlightIssues}
            onChange={(e) => setHighlightIssues(e.target.checked)}
          />
          Resaltar bloqueos y atrasos
        </label>
      </div>

      <div className="tm3-stage">
        <div className="tm3-canvas-wrap" onPointerMove={handleMove}>
          <Canvas
            camera={{ position: [0, 14, 18], fov: 45, near: 0.1, far: 400 }}
            dpr={[1, 2]}
            gl={{ antialias: true }}
          >
            <color attach="background" args={["#eef0ea"]} />
            <hemisphereLight args={["#ffffff", "#b9b2a4", 0.9]} />
            <directionalLight position={[8, 14, 8]} intensity={1.1} />
            <gridHelper args={[90, 90, "#d7d1c4", "#e4dfd3"]} />
            <OrbitControls
              ref={controlsRef}
              makeDefault
              enableDamping
              dampingFactor={0.12}
              maxPolarAngle={Math.PI * 0.48}
              minDistance={2.5}
              maxDistance={110}
            />
            <CameraRig view={view} controlsRef={controlsRef} />

            {selectedProject && board ? (
              <group key={selectedProject.id}>
                <mesh
                  position={[0, BASE_H / 2, 0]}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelection((s) => ({
                      ...s,
                      groupId: null,
                      checklistId: null,
                      taskId: null,
                    }));
                  }}
                >
                  <boxGeometry
                    args={[board.width + 0.7, BASE_H, board.depth + 0.7]}
                  />
                  <meshStandardMaterial color="#dcd6c8" roughness={0.85} />
                </mesh>

                {board.blocks.map((block) => {
                  const dim =
                    selection.groupId !== null &&
                    selection.groupId !== block.group.id;
                  const selectedBlock = selection.groupId === block.group.id;
                  const groupColor = PROJECT_STATE_COLORS[block.state];
                  const tasks = block.group.checklists.flatMap(
                    (c) => c.tasks
                  );
                  const prog = progressOf(tasks);
                  const showRows =
                    selectedBlock ||
                    (!selection.groupId && totalChecklists <= 12);
                  return (
                    <group key={block.group.id}>
                      <mesh
                        position={[block.x, BASE_H + GROUP_H / 2, 0]}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelection((s) => ({
                            ...s,
                            groupId: block.group.id,
                            checklistId: null,
                            taskId: null,
                          }));
                        }}
                        onPointerOver={(e) => {
                          e.stopPropagation();
                          setHover({
                            title: block.group.name,
                            lines: [
                              `Grupo · ${block.group.checklists.length} checklists · ${tasks.length} tareas`,
                              `${prog.pct}% avance`,
                              "Clic para destacar sus checklists",
                            ],
                          });
                        }}
                        onPointerOut={() => setHover(null)}
                      >
                        <boxGeometry
                          args={[block.width, GROUP_H, block.depth]}
                        />
                        <meshStandardMaterial
                          color={groupColor}
                          transparent
                          opacity={dim ? 0.3 : 0.92}
                          roughness={0.7}
                          emissive={selectedBlock ? "#37655a" : "#000000"}
                          emissiveIntensity={selectedBlock ? 0.3 : 0}
                        />
                      </mesh>

                      {block.rows.map((row) => (
                        <mesh
                          key={row.checklist.id}
                          position={[block.x, GROUP_TOP + 0.01, row.z]}
                        >
                          <boxGeometry
                            args={[block.width - 0.2, 0.018, 0.8]}
                          />
                          <meshStandardMaterial
                            color="#f6f3ec"
                            transparent
                            opacity={dim ? 0.35 : 0.95}
                          />
                        </mesh>
                      ))}

                      <Html
                        position={[block.x, 2.15, 0]}
                        center
                        wrapperClass="tm3-html-wrapper"
                      >
                        <div
                          className={`tm3-label tm3-label-group${
                            dim ? " tm3-dim" : ""
                          }`}
                        >
                          {block.group.name}
                        </div>
                      </Html>

                      {showRows
                        ? block.rows.map((row) => (
                            <Html
                              key={row.checklist.id}
                              position={[
                                block.minX - 0.04,
                                GROUP_TOP + 0.45,
                                row.z,
                              ]}
                              wrapperClass="tm3-html-wrapper"
                            >
                              <div
                                className={`tm3-label tm3-label-row${
                                  dim ? " tm3-dim" : ""
                                }`}
                              >
                                {row.checklist.name}
                              </div>
                            </Html>
                          ))
                        : null}
                    </group>
                  );
                })}

                {board.cells.map((cell) => {
                  if (!visibleTaskIds.has(cell.task.id)) return null;
                  const dimByGroup =
                    selection.groupId !== null &&
                    selection.groupId !== cell.groupId;
                  const issue = isIssueTask(cell.task);
                  const dimByIssue = highlightIssues && !issue;
                  const dim = dimByGroup || dimByIssue;
                  const selected = selection.taskId === cell.task.id;
                  const color =
                    dimByIssue && !selected
                      ? "#cfc9bd"
                      : STATUS_COLORS[cell.task.status] ?? "#b9b2a4";
                  const blocked = cell.task.status === "bloqueado";
                  return (
                    <mesh
                      key={cell.task.id}
                      position={[
                        cell.x,
                        cell.baseY + cell.height / 2,
                        cell.z,
                      ]}
                      scale={selected ? [1.15, 1, 1.15] : [1, 1, 1]}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelection({
                          projectId: selection.projectId,
                          groupId: cell.groupId,
                          checklistId: cell.checklistId,
                          taskId: cell.task.id,
                        });
                      }}
                      onPointerOver={(e) => {
                        e.stopPropagation();
                        setHover({
                          title: cell.task.title,
                          lines: [
                            TASK_STATUS_LABELS[cell.task.status] ??
                              cell.task.status,
                            cell.checklistName,
                            cell.task.responsible
                              ? `Responsable: ${cell.task.responsible}`
                              : "Sin responsable",
                          ],
                        });
                      }}
                      onPointerOut={() => setHover(null)}
                    >
                      <boxGeometry
                        args={[CELL_SIZE, cell.height, CELL_SIZE]}
                      />
                      <meshStandardMaterial
                        color={color}
                        transparent={dim}
                        opacity={dim ? 0.18 : 1}
                        roughness={0.55}
                        emissive={
                          selected
                            ? "#1f4a40"
                            : blocked
                              ? "#a8402f"
                              : "#000000"
                        }
                        emissiveIntensity={
                          selected ? 0.4 : blocked ? 0.18 : 0
                        }
                      />
                    </mesh>
                  );
                })}

                {ancestorLine ? (
                  <group>
                    <Line
                      points={ancestorLine.points}
                      color="#1f4a40"
                      lineWidth={2.5}
                    />
                    {ancestorLine.points.map((p, i) => (
                      <mesh key={i} position={p}>
                        <sphereGeometry args={[0.07, 12, 12]} />
                        <meshStandardMaterial color="#1f4a40" />
                      </mesh>
                    ))}
                  </group>
                ) : null}
              </group>
            ) : (
              <group key="global">
                {platforms.items.map((p) => {
                  const color = PROJECT_STATE_COLORS[p.state];
                  const innerW = Math.max(0.4, p.width - 0.6);
                  let acc = 0;
                  return (
                    <group
                      key={p.project.id}
                      position={[p.x, 0, p.z]}
                    >
                      <mesh
                        position={[0, 0.11, 0]}
                        onClick={(e) => {
                          e.stopPropagation();
                          enterProject(p.project.id);
                        }}
                        onPointerOver={(e) => {
                          e.stopPropagation();
                          setHover({
                            title: p.project.name,
                            lines: [
                              PROJECT_STATE_LABELS[p.state],
                              `${p.total} tareas · ${p.pct}% avance`,
                              "Clic para explorar",
                            ],
                          });
                        }}
                        onPointerOut={() => setHover(null)}
                      >
                        <boxGeometry args={[p.width, 0.22, p.depth]} />
                        <meshStandardMaterial
                          color={color}
                          roughness={0.6}
                          metalness={0.05}
                        />
                      </mesh>

                      {p.total > 0
                        ? TASK_STATUSES.map((status) => {
                            const count = p.counts[status] ?? 0;
                            if (!count) return null;
                            const w = (innerW * count) / p.total;
                            const x = -innerW / 2 + acc + w / 2;
                            acc += w;
                            return (
                              <mesh
                                key={status}
                                position={[x, 0.235, 0]}
                              >
                                <boxGeometry
                                  args={[Math.max(0.02, w - 0.02), 0.03, 0.34]}
                                />
                                <meshStandardMaterial
                                  color={STATUS_COLORS[status]}
                                />
                              </mesh>
                            );
                          })
                        : null}

                      <Html
                        position={[0, 0.55, p.depth / 2 + 0.2]}
                        center
                        wrapperClass="tm3-html-wrapper"
                      >
                        <div className="tm3-label tm3-label-project">
                          <span
                            className="tm3-dot"
                            style={{ background: color }}
                          />
                          {p.project.name}
                        </div>
                      </Html>
                    </group>
                  );
                })}
              </group>
            )}
          </Canvas>

          <div className="tm3-controls">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setViewTick((t) => t + 1)}
            >
              Restablecer vista
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!selection.projectId}
              onClick={() =>
                setSelection((s) => ({
                  ...s,
                  groupId: null,
                  checklistId: null,
                  taskId: null,
                }))
              }
            >
              Volver al proyecto
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!selection.projectId}
              onClick={goUp}
            >
              Subir un nivel
            </button>
          </div>

          {hover ? (
            <div
              className="tm3-tooltip"
              role="status"
              ref={tipRef}
              style={{
                left: mouseRef.current.x + 14,
                top: mouseRef.current.y + 14,
              }}
            >
              <strong>{hover.title}</strong>
              {hover.lines.map((line, i) => (
                <span key={i}>{line}</span>
              ))}
            </div>
          ) : null}
        </div>

        <aside className="tm3-panel" aria-label="Detalle de la selección">
          <nav className="tm3-crumb" aria-label="Ruta de exploración">
            <button
              type="button"
              className="tm3-crumb-btn"
              onClick={() =>
                setSelection({
                  projectId: null,
                  groupId: null,
                  checklistId: null,
                  taskId: null,
                })
              }
            >
              Proyectos
            </button>
            {selectedProject ? (
              <>
                <span className="tm3-crumb-sep">›</span>
                <button
                  type="button"
                  className="tm3-crumb-btn"
                  onClick={() =>
                    setSelection({
                      projectId: selectedProject.id,
                      groupId: null,
                      checklistId: null,
                      taskId: null,
                    })
                  }
                >
                  {selectedProject.name}
                </button>
              </>
            ) : null}
            {selectedGroup ? (
              <>
                <span className="tm3-crumb-sep">›</span>
                <button
                  type="button"
                  className="tm3-crumb-btn"
                  onClick={() =>
                    setSelection({
                      projectId: selectedProject?.id ?? null,
                      groupId: selectedGroup.id,
                      checklistId: null,
                      taskId: null,
                    })
                  }
                >
                  {selectedGroup.name}
                </button>
              </>
            ) : null}
            {selectedChecklist ? (
              <>
                <span className="tm3-crumb-sep">›</span>
                <span className="tm3-crumb-current">
                  {selectedChecklist.name}
                </span>
              </>
            ) : null}
            {selectedTask ? (
              <>
                <span className="tm3-crumb-sep">›</span>
                <span className="tm3-crumb-current">
                  {selectedTask.title}
                </span>
              </>
            ) : null}
          </nav>

          <h3 className="tm3-panel-title">{panelTitle}</h3>

          {selectedTask && selectedChecklist && selectedGroup && selectedProject ? (
            <>
              <p className="tm3-task-title">{selectedTask.title}</p>
              <div className="tm3-pill-row">
                <span
                  className={`pill pill-task status-${selectedTask.status}`}
                >
                  {TASK_STATUS_LABELS[selectedTask.status] ??
                    selectedTask.status}
                </span>
                {selectedTask.isFocus ? (
                  <span className="focus-badge focus-on">En foco</span>
                ) : null}
              </div>

              <dl className="tm3-meta">
                <div>
                  <dt>Responsable</dt>
                  <dd>{selectedTask.responsible || "Sin responsable"}</dd>
                </div>
                <div>
                  <dt>Inicio</dt>
                  <dd>{fmtDate(selectedTask.startedAt)}</dd>
                </div>
                <div>
                  <dt>Fin</dt>
                  <dd>{fmtDate(selectedTask.finishedAt)}</dd>
                </div>
              </dl>

              {selectedTask.detail ? (
                <p className="tm3-detail">{selectedTask.detail}</p>
              ) : null}

              <div className="tm3-panel-section">
                <span className="tm3-section-title">Depende de</span>
                {depItems.dependsOn.length === 0 ? (
                  <p className="tm3-note">Sin dependencias.</p>
                ) : (
                  <ul className="tm3-dep-list">
                    {depItems.dependsOn.map((t) => {
                      const pending = !CLOSED.includes(t.status);
                      return (
                        <li key={t.id}>
                          <span
                            className="tm3-dot"
                            style={{
                              background: STATUS_COLORS[t.status] ?? "#b9b2a4",
                            }}
                          />
                          <span className={pending ? "dep-pending" : "dep-ok"}>
                            {t.title}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="tm3-panel-section">
                <span className="tm3-section-title">Bloquea a</span>
                {depItems.blocks.length === 0 ? (
                  <p className="tm3-note">Sin tareas dependientes.</p>
                ) : (
                  <ul className="tm3-dep-list">
                    {depItems.blocks.map((t) => (
                      <li key={t.id}>
                        <span
                          className="tm3-dot"
                          style={{
                            background: STATUS_COLORS[t.status] ?? "#b9b2a4",
                          }}
                        />
                        <span>{t.title}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="tm3-panel-actions">
                <Link
                  className="btn btn-primary btn-sm"
                  href={`/proyectos/${selectedProject.id}/${selectedGroup.id}/${selectedChecklist.id}/${selectedTask.id}`}
                >
                  Abrir tarea
                </Link>
              </div>
            </>
          ) : selectedGroup && selectedProject ? (
            <>
              <p className="tm3-task-title">{selectedGroup.name}</p>
              <Progress tasks={selectedGroup.checklists.flatMap((c) => c.tasks)} />
              <p className="tm3-note">
                {selectedGroup.checklists.length} checklists ·{" "}
                {selectedGroup.checklists.reduce(
                  (sum, c) => sum + c.tasks.length,
                  0
                )}{" "}
                tareas
              </p>
              <div className="tm3-panel-section">
                <span className="tm3-section-title">Estados</span>
                <StatusBreakdown
                  tasks={selectedGroup.checklists.flatMap((c) => c.tasks)}
                />
              </div>
              <div className="tm3-panel-section">
                <span className="tm3-section-title">
                  Checklists ({groupChecklistNames.length})
                </span>
                {groupChecklistNames.length === 0 ? (
                  <p className="tm3-note">Este grupo no tiene checklists.</p>
                ) : (
                  <ul className="tm3-checklist-list">
                    {groupChecklistNames.map((checklist) => {
                      const prog = progressOf(checklist.tasks);
                      return (
                        <li key={checklist.id}>
                          <span>{checklist.name}</span>
                          <b>
                            {prog.closed}/{prog.total}
                          </b>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <p className="tm3-note">
                Haz clic en una celda para ver la tarea.
              </p>
            </>
          ) : selectedProject && board ? (
            <>
              <p className="tm3-task-title">{selectedProject.name}</p>
              {selectedProject.description ? (
                <p className="tm3-detail">{selectedProject.description}</p>
              ) : null}
              <Progress tasks={projectTasks(selectedProject)} />
              <p className="tm3-note">
                {selectedProject.groups.length} grupos ·{" "}
                {totalChecklists} checklists ·{" "}
                {projectTasks(selectedProject).length} tareas
              </p>
              <div className="tm3-panel-section">
                <span className="tm3-section-title">Estados</span>
                <StatusBreakdown tasks={projectTasks(selectedProject)} />
              </div>
              <div className="tm3-panel-section">
                <span className="tm3-section-title">Grupos</span>
                {board.blocks.length === 0 ? (
                  <p className="tm3-note">Este proyecto no tiene grupos.</p>
                ) : (
                  <ul className="tm3-checklist-list">
                    {board.blocks.map((block) => {
                      const tasks = block.group.checklists.flatMap(
                        (c) => c.tasks
                      );
                      const prog = progressOf(tasks);
                      return (
                        <li key={block.group.id}>
                          <button
                            type="button"
                            className="tm3-link-btn"
                            onClick={() =>
                              setSelection({
                                projectId: selectedProject.id,
                                groupId: block.group.id,
                                checklistId: null,
                                taskId: null,
                              })
                            }
                          >
                            {block.group.name}
                          </button>
                          <b>
                            {prog.closed}/{prog.total}
                          </b>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <p className="tm3-note">
                Haz clic en un bloque (grupo) para destacar sus checklists.
              </p>
            </>
          ) : (
            <>
              <p className="tm3-note">
                Cada plataforma es un proyecto; su tamaño indica la cantidad
                de tareas y su color, el estado general. Haz clic en una
                plataforma para explorarla.
              </p>
              <ul className="tm3-project-list">
                {platforms.items.map((p) => (
                  <li key={p.project.id}>
                    <button
                      type="button"
                      className="tm3-project-btn"
                      onClick={() => enterProject(p.project.id)}
                    >
                      <span
                        className="tm3-dot"
                        style={{ background: PROJECT_STATE_COLORS[p.state] }}
                      />
                      <span className="tm3-project-btn-main">
                        <b>{p.project.name}</b>
                        <small>
                          {PROJECT_STATE_LABELS[p.state]} · {p.total} tareas ·{" "}
                          {p.pct}%
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {filtered ? (
            <p className="tm3-filter-note">
              Filtros activos: se muestran{" "}
              {selectedProject
                ? `${projectTasks(selectedProject).filter((t) => visibleTaskIds.has(t.id)).length} de ${projectTasks(selectedProject).length} tareas del proyecto`
                : `${visibleTaskIds.size} de ${taskById.size} tareas`}
              .
            </p>
          ) : null}
        </aside>
      </div>

      <Legend3D />
    </div>
  );
}
