# D'Leña — Eventario

Sistema de gestión de eventos para los salones de banquetes de D'Leña.

Reservas por salón, validación automática de disponibilidad con el margen de limpieza
de 30 minutos, calendario mensual, reporte imprimible para cocina y control de acceso
por usuario.

## Arranque rápido (desarrollo)

Solo necesitás Node 20.11+. No hace falta ningún servidor de base de datos.

```bash
npm install
cp .env.example .env       # los valores por defecto ya funcionan
npm run db:generate
npm run db:deploy          # crea las tablas
npm run db:seed            # crea los tres salones
npm run bootstrap:admin    # crea tu usuario administrador
npm run dev                # http://localhost:3000
```

`npm run dev` levanta dos procesos: Vite en el 3000 y la API en el 4000, con `/api`
redirigido. En producción, Express sirve las dos cosas desde un solo puerto.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Vite + API en paralelo |
| `npm run build` | Compila SPA y servidor a `dist/` |
| `npm start` | Corre lo compilado |
| `npm run lint` | Chequeo de tipos (servidor y web) |
| `npm test` | Tests unitarios y de API (sin base de datos) |
| `npm run test:db` | Tests de integración contra una base real |
| `npm run backup` | Respaldo verificado y comprimido |
| `npm run db:migrate` | Nueva migración en desarrollo |
| `npm run db:deploy` | Aplica migraciones en producción |
| `npm run bootstrap:admin` | Crea un administrador |

## Estructura

Monolito modular: un solo proceso, módulos con frontera explícita.

```
src/shared/     contratos zod, primitivas de tiempo, errores, política de agenda
src/modules/    eventos, salones, autenticación (domain / application / infrastructure / api)
src/server/     composición, configuración, middleware, arranque
src/web/        SPA de React
src/testing/    dobles en memoria de todos los puertos
```

Las reglas de negocio viven en `src/modules/*/domain` y no dependen de la base de
datos ni de HTTP. Los servicios dependen de interfaces, no de Prisma; el único lugar
que elige implementaciones concretas es `src/server/container.ts`.

## Despliegue

Ver **[DEPLOYMENT.md](./DEPLOYMENT.md)** — instalación en el servidor Windows, arranque
con PM2, respaldos programados y postura de seguridad.

## Notas técnicas

- **Base de datos:** SQLite vía Prisma 7 — un archivo, sin servidor que administrar.
  Medido: 250.000 reservas ocupan 33 MB y la consulta de disponibilidad tarda 0,005 ms.
- **Fechas y horas** se guardan como texto (`YYYY-MM-DD`, `HH:mm`), no como DATETIME:
  una reserva es un hecho de reloj de pared sobre un salón, y guardarla como instante
  la haría depender de la zona horaria del servidor.
- **Contraseñas** con `scrypt` de la librería estándar de Node — sin dependencias
  nativas que compilar en Windows.
- **Reservas** se escriben dentro de una transacción; SQLite serializa las escrituras,
  así que dos personas reservando el mismo salón al mismo tiempo no pueden duplicar la
  reserva. Verificado con `npm run test:db`.
