"use client";

import dynamic from "next/dynamic";
import type { Map3DDep, Map3DProject } from "./task-map-3d";

const TaskMap3D = dynamic(
  () => import("./task-map-3d").then((mod) => mod.TaskMap3D),
  {
    ssr: false,
    loading: () => <div className="tm3-loading">Cargando mapa 3D…</div>,
  }
);

export function TaskMap3DMount({
  projects,
  deps,
}: {
  projects: Map3DProject[];
  deps: Map3DDep[];
}) {
  return <TaskMap3D projects={projects} deps={deps} />;
}
