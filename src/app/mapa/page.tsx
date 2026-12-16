import Link from "next/link";
import { listActiveProjectOptions, listMapData } from "@/queries";
import { Card, EmptyState } from "@/components/ui";
import { TaskMapMount } from "@/components/task-map";

export const dynamic = "force-dynamic";

export default async function MapaPage({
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
            (checklistTotal, checklist) => checklistTotal + checklist.tasks.length,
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
          <h1 className="page-title">Mapa de tareas</h1>
          <p className="page-subtitle">
            Cada proyecto contiene sus grupos, cada grupo sus checklists y cada
            checklist sus tareas en orden, de izquierda a derecha. Las líneas
            muestran las dependencias entre tareas.
          </p>
        </div>
        <div className="page-actions">
          <Link href="/mapa-3d" className="btn btn-secondary btn-sm">
            Abrir mapa 3D
          </Link>
        </div>
      </div>

      <nav className="project-filter" aria-label="Filtrar tareas por proyecto">
        <span className="project-filter-label">Proyecto</span>
        <div className="project-filter-options">
          <Link
            href="/mapa"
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
                href={`/mapa?proyecto=${encodeURIComponent(project.id)}`}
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
            <TaskMapMount projects={mapProjects} deps={deps} />
          </div>
        </Card>
      )}
    </>
  );
}
