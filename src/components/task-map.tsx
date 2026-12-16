"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TASK_CLOSED_STATUSES, TASK_STATUS_LABELS } from "@/domain/constants";

export type MapTask = {
  id: string;
  title: string;
  status: string;
  isFocus: boolean;
  sortOrder: number;
};

export type MapChecklist = {
  id: string;
  name: string;
  tasks: MapTask[];
};

export type MapGroup = {
  id: string;
  name: string;
  checklists: MapChecklist[];
};

export type MapProject = {
  id: string;
  name: string;
  groups: MapGroup[];
};

export type MapDep = {
  taskId: string;
  dependsOnTaskId: string;
};

type Props = {
  projects: MapProject[];
  deps: MapDep[];
};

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

const PENDING_COLOR = "#a8402f";
const DONE_COLOR = "#4a7345";

type Edge = {
  key: string;
  d: string;
  pending: boolean;
};

function Legend() {
  return (
    <div className="tm-legend" aria-label="Leyenda del mapa">
      <div className="tm-legend-block">
        <span className="tm-legend-title">Jerarquía</span>
        <ol className="tm-legend-steps">
          <li>Proyecto</li>
          <li>Grupo</li>
          <li>Checklist</li>
          <li>Tareas en orden</li>
        </ol>
      </div>

      <div className="tm-legend-block">
        <span className="tm-legend-title">Color de tarjeta: estado</span>
        <ul className="tm-legend-items">
          {Object.keys(STATUS_COLORS).map((status) => (
            <li key={status}>
              <span
                className="tm-swatch"
                style={{ background: STATUS_COLORS[status] }}
              />
              {TASK_STATUS_LABELS[status] ?? status}
            </li>
          ))}
        </ul>
      </div>

      <div className="tm-legend-block">
        <span className="tm-legend-title">Figuras y líneas</span>
        <ul className="tm-legend-items">
          <li>
            <span className="tm-focus-mark">▲ En foco</span>
            Tarea en foco
          </li>
          <li>
            <span className="tm-line-sample tm-line-pending" />
            Depende de una tarea sin cerrar
          </li>
          <li>
            <span className="tm-line-sample tm-line-done" />
            La tarea requerida ya está cerrada
          </li>
          <li>
            <span className="tm-order tm-order-sample">n</span>
            Orden dentro de la checklist
          </li>
        </ul>
      </div>
    </div>
  );
}

/** Tablero jerárquico en 2D con líneas SVG de dependencias. */
export function TaskMapMount({ projects, deps }: Props) {
  const boardRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef(new Map<string, HTMLLIElement>());
  const [edges, setEdges] = useState<Edge[]>([]);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const statusById = useMemo(() => {
    const map = new Map<string, string>();
    for (const project of projects) {
      for (const group of project.groups) {
        for (const checklist of group.checklists) {
          for (const task of checklist.tasks) map.set(task.id, task.status);
        }
      }
    }
    return map;
  }, [projects]);

  const recompute = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;
    const base = board.getBoundingClientRect();
    const next: Edge[] = [];

    for (const dep of deps) {
      const fromEl = cardRefs.current.get(dep.taskId);
      const toEl = cardRefs.current.get(dep.dependsOnTaskId);
      if (!fromEl || !toEl) continue;
      const a = fromEl.getBoundingClientRect();
      const b = toEl.getBoundingClientRect();
      const ax = a.left - base.left + a.width / 2;
      const bx = b.left - base.left + b.width / 2;
      const targetBelow = b.top >= a.top;
      const y1 = (targetBelow ? a.bottom : a.top) - base.top;
      const y2 = (targetBelow ? b.top : b.bottom) - base.top;
      const bend = Math.max(26, Math.abs(y2 - y1) * 0.45);
      const c1 = targetBelow ? y1 + bend : y1 - bend;
      const c2 = targetBelow ? y2 - bend : y2 + bend;
      const status = statusById.get(dep.dependsOnTaskId) ?? "";
      next.push({
        key: `${dep.taskId}-${dep.dependsOnTaskId}`,
        d: `M ${ax} ${y1} C ${ax} ${c1}, ${bx} ${c2}, ${bx} ${y2}`,
        pending: !TASK_CLOSED_STATUSES.includes(status),
      });
    }

    const width = Math.round(base.width);
    const height = Math.round(base.height);
    setSize((prev) =>
      prev.width === width && prev.height === height ? prev : { width, height }
    );
    setEdges(next);
  }, [deps, statusById]);

  useLayoutEffect(() => {
    recompute();
    const board = boardRef.current;
    if (!board) return;
    const observer = new ResizeObserver(() => recompute());
    observer.observe(board);
    window.addEventListener("resize", recompute);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", recompute);
    };
  }, [recompute]);

  return (
    <div className="taskmap-host">
      <Legend />

      <div className="tm-board" ref={boardRef}>
        <svg
          className="tm-lines"
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
          aria-hidden="true"
        >
          <defs>
            <marker
              id="tm-arrow-pending"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill={PENDING_COLOR} />
            </marker>
            <marker
              id="tm-arrow-done"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill={DONE_COLOR} />
            </marker>
          </defs>
          {edges.map((edge) => {
            const color = edge.pending ? PENDING_COLOR : DONE_COLOR;
            return (
              <path
                key={edge.key}
                d={edge.d}
                fill="none"
                stroke={color}
                strokeWidth={1.8}
                strokeOpacity={0.85}
                markerEnd={`url(#${
                  edge.pending ? "tm-arrow-pending" : "tm-arrow-done"
                })`}
              />
            );
          })}
        </svg>

        {projects.map((project) => {
          const checklistCount = project.groups.reduce(
            (total, group) => total + group.checklists.length,
            0
          );
          const taskCount = project.groups.reduce(
            (total, group) =>
              total +
              group.checklists.reduce(
                (sum, checklist) => sum + checklist.tasks.length,
                0
              ),
            0
          );

          return (
            <section className="tm-project" key={project.id}>
              <header className="tm-project-head">
                <span className="tm-level-tag tm-level-project">Proyecto</span>
                <h2 className="tm-project-name">{project.name}</h2>
                <span className="tm-project-count">
                  {project.groups.length} grupos · {checklistCount} checklists ·{" "}
                  {taskCount} tareas
                </span>
              </header>

              <div className="tm-groups">
                {project.groups.length === 0 ? (
                  <p className="tm-empty">Este proyecto no tiene grupos.</p>
                ) : null}

                {project.groups.map((group) => (
                  <div className="tm-group" key={group.id}>
                    <div className="tm-group-head">
                      <span className="tm-level-tag tm-level-group">Grupo</span>
                      <span className="tm-group-name">{group.name}</span>
                    </div>

                    <div className="tm-checklists">
                      {group.checklists.length === 0 ? (
                        <p className="tm-empty">Este grupo no tiene checklists.</p>
                      ) : null}

                      {group.checklists.map((checklist) => (
                        <div className="tm-checklist" key={checklist.id}>
                          <div className="tm-checklist-head">
                            <span className="tm-level-tag tm-level-checklist">
                              Checklist
                            </span>
                            <span className="tm-checklist-name">
                              {checklist.name}
                            </span>
                            <span className="tm-checklist-count">
                              {checklist.tasks.length} tareas
                            </span>
                          </div>

                          {checklist.tasks.length === 0 ? (
                            <p className="tm-empty">Sin tareas.</p>
                          ) : (
                            <ol className="tm-tasks">
                              {checklist.tasks.map((task, index) => (
                                <li
                                  key={task.id}
                                  className={`tm-card${
                                    task.status === "cancelado"
                                      ? " tm-card-cancelled"
                                      : ""
                                  }`}
                                  style={{
                                    borderLeftColor:
                                      STATUS_COLORS[task.status] ?? "#b9b2a4",
                                  }}
                                  ref={(el) => {
                                    if (el) cardRefs.current.set(task.id, el);
                                    else cardRefs.current.delete(task.id);
                                  }}
                                >
                                  <div className="tm-card-top">
                                    <span className="tm-order">{index + 1}</span>
                                    {task.isFocus ? (
                                      <span className="tm-focus-mark">
                                        ▲ En foco
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="tm-card-title">{task.title}</div>
                                  <div className="tm-card-status">
                                    <span
                                      className="tm-dot"
                                      style={{
                                        background:
                                          STATUS_COLORS[task.status] ?? "#b9b2a4",
                                      }}
                                    />
                                    {TASK_STATUS_LABELS[task.status] ??
                                      task.status}
                                  </div>
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
