GinOrden es una aplicación web propia para organizar proyectos, agrupaciones, checklists y tareas. Esta ficha resume su arquitectura, despliegue y condiciones operativas conocidas al 30 de noviembre de 2026.

> [!CALLOUT] ⚠️
>
> **Información pendiente:** deben confirmarse la URL pública, los responsables, la fecha inicial de puesta en producción, el proveedor del VPS y los procedimientos formales de respaldo, recuperación y atención de incidentes.

# 1. Identificación

| Campo | Información |
| - | - |
| Código | `SIS-001` |
| Nombre | `GinOrden` |
| Tipo | `Software propio` |
| Descripción / propósito | Aplicación web para gestionar proyectos, agrupaciones, checklists y tareas. Centraliza el trabajo pendiente, el foco actual, las dependencias y el historial de cambios. |
| Estado | `Producción` |
| Criticidad | `Media, por confirmar` |
| Área usuaria | `Pendiente de definir` |
| Responsable funcional | `Pendiente de definir` |
| Responsable técnico | `Pendiente de definir` |
| Fecha de puesta en producción | `Pendiente de confirmar` |
| Última revisión de esta ficha | `2026-11-30` |

# 2. Acceso y ubicación

| Campo | Información |
| - | - |
| URL de producción | `Pendiente de registrar` |
| URL de pruebas | `No aplica / no se identificó un ambiente de pruebas independiente` |
| Repositorio de código | [github.com/ginogro/todo](https://github.com/ginogro/todo) |
| Servidor, plataforma o proveedor | `VPS Linux; proveedor e identificador pendientes de registrar` |
| Ruta de despliegue | `/opt/todo-production/current` |
| Documentación relacionada | `DISENO.md` en la raíz del repositorio; flujo `.github/workflows/deploy-production.yaml` |

# 3. Componentes técnicos

| Componente | Tecnología / versión | Observaciones |
| - | - | - |
| Frontend | `Next.js 14.2.35, React 18.3.1, TypeScript` | App Router, componentes de servidor y CSS global. |
| Backend / API | `Next.js 14.2.35, Server Actions, Zod 3.25.76` | No existe una API externa separada; las mutaciones usan acciones de servidor. |
| Base de datos | `SQLite con Prisma 5.22.0` | Archivo lógico `db/dev.db`, persistido en producción bajo `/opt/todo-production/shared/db`. |
| Hosting / ejecución | `VPS Linux, Node.js, systemd` | Servicio `ginorden.service`; aplicación expuesta internamente en el puerto `3001`. |
| Autenticación | `No implementada` | El repositorio no contiene inicio de sesión ni control de acceso de aplicación. La exposición pública y controles perimetrales deben confirmarse. |

# 4. Integraciones y dependencias

| Sistema o servicio relacionado | Propósito | Dirección / interfaz | Impacto si falla |
| - | - | - | - |
| GitHub | Almacenar el código fuente y entregar la revisión exacta para despliegue. | `Git sobre HTTPS` | `Alto para nuevos despliegues; bajo para la ejecución ya instalada` |
| GitHub Actions | Ejecutar el despliegue automático al VPS cuando cambia la rama `main` o se inicia manualmente. | `Workflow + SSH` | `Alto para despliegues; bajo para la ejecución actual` |
| VPS Linux | Ejecutar GinOrden y conservar la base SQLite compartida. | `SSH, systemd y HTTP local en puerto 3001` | `Alto` |
| Registro npm | Descargar dependencias durante `npm ci`. | `HTTPS` | `Alto para compilaciones y despliegues; bajo para la ejecución actual` |

# 5. Operación y continuidad

| Aspecto | Definición / enlace al procedimiento |
| - | - |
| Responsable de soporte | `Pendiente de definir` |
| Horario de soporte | `Pendiente de definir` |
| Monitoreo y alertas | Sólo se identificó una comprobación HTTP durante el despliegue (`curl` a `127.0.0.1:3001`). `No hay monitoreo continuo documentado`. |
| Respaldos | `No existe un procedimiento automatizado documentado`. La base SQLite permanece fuera de cada release en `/opt/todo-production/shared/db`, pero la persistencia no constituye un respaldo. |
| Recuperación / restauración | El workflow realiza rollback automático de la versión de la aplicación si falla la comprobación posterior al despliegue. `La restauración de la base de datos está pendiente de documentar`. |
| Procedimiento de despliegue | Workflow [deploy-production.yaml](https://github.com/ginogro/todo/blob/main/.github/workflows/deploy-production.yaml): checkout del commit, instalación, enlace de la base persistente, compilación, cambio de symlink, reinicio y comprobación HTTP. |
| Procedimiento ante incidentes | `Pendiente de definir` |
| Gestión de credenciales | Secretos de GitHub Actions: `VPS_SSH_PRIVATE_KEY`, `VPS_KNOWN_HOSTS`, `VPS_HOST` y `VPS_USER`; no se registran valores en esta ficha. |

# 6. Proveedor, licencias y contratos

| Campo | Información |
| - | - |
| Proveedor | `Proveedor del VPS pendiente de registrar` |
| Contacto de soporte | `Pendiente de registrar` |
| Tipo de licencia / plan | `No se identificó un archivo de licencia del software ni el plan del VPS` |
| Vencimiento o renovación | `Pendiente de registrar` |
| Referencia de contrato / SLA | `No aplica / pendiente de confirmar` |

# 7. Riesgos y consideraciones

- **Riesgo principal:** la aplicación no implementa autenticación y concentra sus datos en un único archivo SQLite sin un respaldo automatizado documentado.

- **Medida de mitigación:** restringir el acceso mediante controles perimetrales del VPS, implementar copias periódicas verificadas de la base de datos y documentar una prueba de restauración.

- **Limitaciones conocidas:** no hay ambiente de pruebas independiente, monitoreo continuo, procedimiento formal de incidentes ni restauración de base de datos documentados. SQLite también limita el escalamiento horizontal y la concurrencia de escritura.

# 8. Historial de revisiones

| Fecha | Versión de ficha | Cambio realizado | Responsable |
| - | - | - | - |
| `2026-11-30` | `1.0` | `Creación de la ficha a partir del repositorio y la configuración de despliegue` | `Pendiente de registrar` |

---

**Criterio de uso:** completar todos los campos aplicables; indicar `No aplica` cuando corresponda. Los detalles extensos —diagramas, credenciales gestionadas, manuales, configuración y pruebas— deben mantenerse en documentos separados y enlazarse desde esta ficha.
