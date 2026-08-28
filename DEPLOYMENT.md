# Despliegue — D'Leña Eventario

El sistema corre en **una sola computadora dentro del restaurante**, independiente del
servidor del casino. No hay servidor de base de datos: la base es un archivo SQLite que
maneja la propia aplicación.

Eso es deliberado. Menos piezas que arrancar en orden, ningún servicio que registrar,
ningún archivo de configuración que pueda apuntar al directorio equivocado, y nada que
se corrompa por un apagado sucio. El respaldo es copiar un archivo.

---

## 1. Requisitos

| Componente | Versión | Nota |
|---|---|---|
| Windows | 10 u 11 | Cualquier PC razonable; una mini-PC alcanza de sobra |
| Node.js | 20.11 o superior | [nodejs.org](https://nodejs.org) — instalar la versión LTS |
| Espacio en disco | ~2 GB | La base crece unos 30 MB cada 250.000 reservas |

No hace falta MariaDB, MySQL, XAMPP ni SQL Server.

La computadora conviene que tenga IP fija (o reserva DHCP en el router) para que la
dirección no cambie, y de ser posible un UPS.

### Si se instala en la PC de la caja

Es viable — la aplicación usa unos 120 MB de RAM y prácticamente nada de CPU, así que
no compite con Excel ni con los reportes del POS. Pero hay cuatro cosas que **sí** hay
que resolver antes:

1. **Excluir la carpeta de la base del antivirus.** El análisis en tiempo real puede
   bloquear el archivo mientras la aplicación escribe y provocar errores de
   "database is locked". Excluí `C:\Apps\Eventario\prisma\data`.

2. **Verificar que PM2 sobreviva al cierre de sesión.** Si el personal inicia y cierra
   sesión en esa PC, los procesos iniciados de forma interactiva mueren al salir. La
   tarea programada "PM2 Resurrect" (paso 5) arranca PM2 independiente de la sesión;
   **probá cerrar sesión y volver a entrar**, y confirmá con `pm2.cmd list` que
   Eventario sigue arriba.

3. **Apagado ordenado al cerrar.** La aplicación está configurada con
   `PRAGMA synchronous = FULL` justamente porque esta máquina se apaga a diario, a
   veces de golpe. Aun así, apagar Windows correctamente en lugar de cortar la energía
   evita problemas en el resto del sistema.

4. **Respaldo fuera de la máquina, sin excepción.** Concentrar la caja y las reservas
   en una sola PC significa que un disco muerto se lleva las dos cosas. Configurá
   `--offsite` (paso 7) apuntando a una carpeta sincronizada o a un disco de red.

Y una pregunta que conviene contestar antes: **¿alguien necesita consultar o cargar
reservas fuera del horario del restaurante?** Si la PC se apaga al cerrar, el sistema
no está disponible hasta la próxima apertura. Si hace falta acceso fuera de hora —
tomar una reserva por teléfono a la mañana, revisar el evento del día siguiente — la
aplicación necesita una máquina que quede encendida.

```powershell
node --version    # debe imprimir v20.x o superior
```

---

## 2. Instalar

Copiá el código a `C:\Apps\Eventario` (con `git clone` o descargando el ZIP), y desde
esa carpeta:

```powershell
cd C:\Apps\Eventario
npm.cmd ci
```

> En PowerShell usá `npm.cmd` en lugar de `npm`: la directiva de ejecución de scripts
> bloquea el envoltorio `npm.ps1`. Desde `cmd` funciona `npm` a secas.

`npm ci` compila una dependencia nativa (`better-sqlite3`), que normalmente se descarga
ya compilada para Windows. Si fallara pidiendo un compilador de C++, instalá las
herramientas con `npm.cmd install --global windows-build-tools` o instalá
"Desktop development with C++" desde el instalador de Visual Studio.

---

## 3. Configurar

```powershell
Copy-Item .env.example .env
notepad .env
```

Para una instalación estándar no hace falta cambiar nada — los valores por defecto ya
apuntan la base a `./prisma/data/eventario.db` dentro de la carpeta de la aplicación.
Revisá que diga:

```
DATABASE_URL="file:./prisma/data/eventario.db"
NODE_ENV="production"
PORT="4000"
HOST="0.0.0.0"
SESSION_TTL_HOURS="12"
COOKIE_SECURE="false"
LOG_LEVEL="info"
```

La ruta se resuelve contra la carpeta del proyecto, no contra el directorio desde el
que se ejecute el proceso, así que arrancar la aplicación desde otro lado no crea una
segunda base vacía por accidente.

---

## 4. Crear la base, los salones y el primer usuario

```powershell
npm.cmd run db:generate
npm.cmd run db:deploy
npm.cmd run db:seed
npm.cmd run bootstrap:admin
```

- `db:deploy` crea las tablas y las restricciones.
- `db:seed` crea los tres salones (El Cedro 30, Encinos 40, El Roble 20). Es
  idempotente: correrlo dos veces no duplica nada.
- `bootstrap:admin` es interactivo y pide usuario, nombre y contraseña (mínimo 12
  caracteres). **No existe ninguna cuenta por defecto**: una contraseña conocida
  escrita en el repositorio es la forma más común en que un sistema interno se
  compromete.

Para instalación desatendida acepta variables de entorno:

```powershell
$env:ADMIN_USERNAME='gerente'; $env:ADMIN_DISPLAY_NAME='Gerente'; $env:ADMIN_PASSWORD='...'
npm.cmd run bootstrap:admin
```

---

## 5. Compilar y arrancar con PM2

```powershell
npm.cmd install --global pm2
npm.cmd run build
pm2.cmd start ecosystem.config.cjs
pm2.cmd save
```

`pm2 save` **no es opcional**: es lo que permite que la aplicación vuelva sola después
de un reinicio.

Para que PM2 arranque con Windows, registrá una tarea programada (PowerShell **como
administrador**):

```powershell
$action = New-ScheduledTaskAction -Execute "$env:APPDATA\npm\pm2.cmd" -Argument "resurrect"
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType S4U -RunLevel Highest
Register-ScheduledTask -TaskName "PM2 Resurrect" -Action $action -Trigger $trigger -Principal $principal
```

Verificar:

```powershell
pm2.cmd list
curl http://localhost:4000/api/health
```

Operación diaria:

```powershell
pm2.cmd restart eventario
pm2.cmd logs eventario
pm2.cmd monit
```

---

## 6. Abrir el puerto en el firewall

```powershell
New-NetFirewallRule -DisplayName "Eventario (HTTP 4000)" `
  -Direction Inbound -Protocol TCP -LocalPort 4000 `
  -Action Allow -Profile Domain,Private
```

`-Profile Domain,Private` deja fuera las redes públicas a propósito.

Averiguá la IP con `ipconfig` y probá desde cualquier equipo del restaurante:

```
http://192.168.x.x:4000
```

---

## 7. Respaldos

**Esto es lo más importante de toda la guía.** Todas las reservas viven en un archivo,
en un disco, en una computadora. Si ese disco falla y no hay copia en otro lado, se
pierde todo.

```powershell
cd C:\Apps\Eventario
npm.cmd run backup -- --offsite "D:\respaldos"
```

El script usa `VACUUM INTO`, que toma una copia consistente **con la aplicación
funcionando** — no hay que detener nada. Después verifica la copia con
`integrity_check`, la comprime, y solo entonces borra las que superan los 30 días.

Programalo a diario (PowerShell **como administrador**). Poné `--offsite` apuntando a
una carpeta sincronizada (OneDrive, Google Drive) o a un disco de red:

```powershell
$action  = New-ScheduledTaskAction -Execute "node.exe" -Argument "scripts\backup.mjs --offsite `"D:\respaldos`"" -WorkingDirectory "C:\Apps\Eventario"
$trigger = New-ScheduledTaskTrigger -Daily -At 4am
Register-ScheduledTask -TaskName "Eventario Backup" -Action $action -Trigger $trigger -User "SYSTEM" -RunLevel Highest
```

**Revisá de vez en cuando la columna "Resultado de la última ejecución"** en el
Programador de tareas. El script devuelve un código distinto de cero si algo falla, y
un respaldo que falla sin que nadie mire es peor que no tener respaldo, porque genera
confianza injustificada.

### Restaurar

```powershell
pm2.cmd stop eventario
# Descomprimí el .gz y reemplazá el archivo de la base:
Copy-Item "D:\respaldos\eventario-2026-08-28T04-00-00.db" C:\Apps\Eventario\prisma\data\eventario.db -Force
pm2.cmd start eventario
```

**Probá una restauración al menos una vez.** Un respaldo que nunca se restauró es una
suposición, no un respaldo.

---

## 8. Actualizar

```powershell
cd C:\Apps\Eventario
npm.cmd run backup            # siempre antes de actualizar
pm2.cmd stop eventario
git pull
npm.cmd ci
npm.cmd run db:deploy
npm.cmd run build
pm2.cmd restart eventario
```

---

## Postura de seguridad

**Cubierto:**

- Contraseñas con scrypt (memory-hard, salt por usuario, parámetros versionados en
  cada hash para poder subir el costo sin invalidar las existentes).
- Sesiones opacas en cookie `httpOnly` + `SameSite=Strict`; en la base solo se guarda
  el hash SHA-256 del token, así que una copia robada del archivo no da sesiones
  utilizables.
- Roles admin/staff aplicados en el servidor, no solo escondiendo botones.
- Límite de 10 intentos de login fallidos cada 15 minutos por IP.
- El login no distingue entre "usuario inexistente" y "contraseña incorrecta", ni en el
  mensaje ni en el tiempo de respuesta.
- Validación de toda entrada con Zod, y restricciones `CHECK` en la base como última
  línea (formato de fecha y hora, fin posterior al inicio, motivo de cancelación).
- Cabeceras de seguridad vía Helmet (CSP, `nosniff`, `frame-ancestors 'none'`).
- Las reservas se escriben dentro de una transacción; SQLite serializa las escrituras,
  así que dos personas reservando el mismo salón al mismo tiempo no pueden duplicar la
  reserva. Verificado con `npm run test:db`.

**No cubierto — decisiones conscientes:**

- **El tráfico HTTP viaja sin cifrar por la red del restaurante.** Se accede por IP, así
  que no hay certificado. Es aceptable en una LAN de confianza y es la razón de
  `COOKIE_SECURE=false`, `hsts` desactivado y `upgradeInsecureRequests: null` en la CSP.
  Las tres cosas se mueven juntas si algún día se agrega TLS.
  **Nunca expongas este puerto a internet así.**
- **No hay 2FA.** Con pocos usuarios en una red cerrada, no compensa la fricción.
- **El archivo de la base no está cifrado.** Cualquiera con acceso al disco puede
  leerlo. Las contraseñas están hasheadas, pero las reservas no. Si eso importa, hay
  que cifrar el disco con BitLocker.

---

## Diagnóstico

| Síntoma | Dónde mirar |
|---|---|
| No arranca | `pm2 logs eventario`; suele ser `DATABASE_URL` o permisos sobre el archivo |
| "Cannot open the database" | ¿Existe `prisma\data\`? ¿Tiene permiso de escritura el usuario de PM2? |
| No se puede entrar desde otra PC | Regla de firewall; `HOST` debe ser `0.0.0.0` |
| La sesión se cierra sola | `SESSION_TTL_HOURS`; `COOKIE_SECURE` debe ser `false` en HTTP |
| Cambios no aparecen tras actualizar | ¿Corriste `npm run build` y `pm2 restart eventario`? |
| No vuelve tras reiniciar | ¿Corriste `pm2 save`? ¿Existe la tarea "PM2 Resurrect"? |

---

## Nota sobre `scripts/backup-databases.ps1`

Ese script **no es para esta instalación**. Respalda el MariaDB del servidor del
casino (bases del casino, `turnosdb`, `phpmyadmin`) y se conserva acá porque se escribió
durante este proyecto. Eventario usa `npm run backup`.
