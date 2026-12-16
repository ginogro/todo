import Link from "next/link";
import { listActiveProjectOptions, listMapData } from "@/queries";
import { Card, EmptyState } from "@/components/ui";
import { TaskMap3DMount } from "@/components/task-map-3d-mount";

export const dynamic = "force-dynamic";

export default async function Mapa3DPage({
  searchParams,
}: {
  searchParams: { proyecto?: string };
}) {
  const projects = await listActiveProjectOptions();
  const selectedProjectId = projects.some(
    (project) => project.id === searchParams.proyecto
  )
    ? searchParams.proyecto
    : undefined;
  const { projects: mapProjects, deps } = await listMapData(selectedProjectId);

  const taskCount = mapProjects.reduce(
    (total, project) =>
      total +
      project.groups.reduce(
        (groupTotal, group) =>
          groupTotal +
          group.checklists.reduce(
            (checklistTotal, checklist) =>
              checklistTotal + checklist.tasks.length,
            0
          ),
        0
      ),
    0
  );

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Mapa 3D de tareas</h1>
          <p className="page-subtitle">
            Vista de islas: cada plataforma es un proyecto y su tamaño depende
            de la cantidad de tareas. Haz clic en un proyecto para desplegar
            sus grupos (eje X), checklists (eje Z) y tareas (celdas). Arrastra
            para rotar y usa la rueda para acercar.
          </p>
        </div>
        <div className="page-actions">
          <Link href="/mapa" className="btn btn-secondary btn-sm">
            Abrir tablero 2D
          </Link>
        </div>
      </div>

      <nav className="project-filter" aria-label="Filtrar tareas por proyecto">
        <span className="project-filter-label">Proyecto</span>
        <div className="project-filter-options">
          <Link
            href="/mapa-3d"
            className={`project-filter-option${
              !selectedProjectId ? " project-filter-option-active" : ""
            }`}
            aria-current={!selectedProjectId ? "page" : undefined}
          >
            Todos
          </Link>
          {projects.map((project) => {
            const isSelected = project.id === selectedProjectId;
            return (
              <Link
                key={project.id}
                href={`/mapa-3d?proyecto=${encodeURIComponent(project.id)}`}
                className={`project-filter-option${
                  isSelected ? " project-filter-option-active" : ""
                }`}
                aria-current={isSelected ? "page" : undefined}
              >
                {project.name}
              </Link>
            );
          })}
        </div>
      </nav>

      {taskCount === 0 ? (
        <Card>
          <EmptyState>No hay tareas activas para mostrar en el mapa.</EmptyState>
        </Card>
      ) : (
        <Card>
          <div className="card-body">
            <TaskMap3DMount projects={mapProjects} deps={deps} />
          </div>
        </Card>
      )}
    </>
  );
}
