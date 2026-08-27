# Despliegue — D'Leña Eventario

Guía para instalar el sistema en el servidor Windows del restaurante, que ya corre
XAMPP (Apache + MariaDB) para otros sitios. La aplicación se accede por IP desde la
red local.

---

## 0. Lo que ya hay en ese servidor

Verificado con `scripts/check-server.ps1`:

| Componente | Estado | Puerto |
|---|---|---|
| Apache 2.4 (XAMPP) | servicio de Windows, automático | 80, 443 |
| MariaDB 10.4.32 (XAMPP) | servicio de Windows `mysql`, automático | 3306 |
| Node.js | v22.17.0 | — |
| PM2 | corriendo, gestiona `turnos-backend` | 3001 |
| Instalación viva | **`C:\xampp1`** (no `C:\xampp`, que es un archivo de 2024) | — |
| SQL Server | no existe en esta máquina | — |
| Puerto 4000 | libre | — |

Eventario usa el 4000, así que no choca con Apache ni con MariaDB.

> **Sobre "MySQL" y MariaDB.** XAMPP dice "MySQL" en el panel, la carpeta es
> `C:\xampp\mysql\` y el binario es `mysql.exe`, pero el motor es **MariaDB** desde
> hace años: `mysql.exe --version` responde `Distrib 10.4.25-MariaDB`. Para Prisma da
> igual — usa el provider `mysql` para ambos — pero conviene saberlo al buscar
> documentación o herramientas.

---

## 1. Requisitos

| Componente | Versión | Nota |
|---|---|---|
| Node.js | 20.11+ | Ya instalado (v22.17.0) |
| MariaDB | 10.2.1+ | Ya instalado con XAMPP (10.4.25) |
| PM2 | ya instalado | Ya gestiona `turnos-backend`; Eventario usa el mismo |

---

## 2. Preparar la base de datos

### La instalación viva es `C:\xampp1`

Esta máquina tiene dos instalaciones de XAMPP. La que sirve al casino es
**`C:\xampp1`**; `C:\xampp` contiene datos de agosto de 2024 y no debe tocarse.
Confirmalo en cualquier momento con:

```powershell
Get-CimInstance Win32_Service -Filter "Name='mysql'" | Select-Object PathName
```

Debe decir `C:\xampp1\mysql\bin\mysqld.exe --defaults-file=c:\xampp1\mysql\bin\my.ini`.

> **Nunca arranques `mysqld` a mano sin `--defaults-file`.** En agosto de 2026 eso
> levantó el servidor sobre los datos de 2024 y costó varias horas de diagnóstico.
> Usá siempre el servicio: `Restart-Service mysql`.

### Crear la base y el usuario

Abrí phpMyAdmin (`http://localhost/phpmyadmin`) o la consola
`C:\xampp1\mysql\bin\mysql.exe -u root -p` y ejecutá esto **una sola vez**:

```sql
CREATE DATABASE eventario
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE USER 'eventario_app'@'localhost'
  IDENTIFIED BY 'PONE_AQUI_UNA_CONTRASEÑA_LARGA';

GRANT ALL PRIVILEGES ON eventario.* TO 'eventario_app'@'localhost';
FLUSH PRIVILEGES;
```

Dos cosas que importan:

- **`utf8mb4` no es opcional.** XAMPP viejo usa `latin1` por defecto, y bajo esa
  codificación "Salón" y "Cumpleaños" se guardan corruptos sin arreglo posterior.
- **No uses `root`.** Ese usuario solo alcanza la base `eventario`; si la aplicación
  se ve comprometida, las bases de los otros sitios quedan fuera de alcance.

Probá la conexión antes de seguir:

```powershell
C:\xampp1\mysql\bin\mysql.exe -u eventario_app -p -D eventario -e "SELECT 1;"
```

---

## 3. Instalar la aplicación

```powershell
# Copiá el código a, por ejemplo, C:\Apps\Eventario
cd C:\Apps\Eventario

npm ci                # instalación completa, incluidas dependencias de desarrollo
npm run db:generate   # genera el cliente Prisma
```

> **Instalación completa, no `--omit=dev`.** `db:deploy` y `db:generate` usan el CLI
> de Prisma, y `db:seed` y `bootstrap:admin` corren con `tsx`. Todas son dependencias
> de desarrollo, y cada actualización con cambios de esquema las vuelve a necesitar.

Creá `.env` copiando `.env.example` y completá `DATABASE_URL`:

```
DATABASE_URL="mysql://eventario_app:LA_QUE_PUSISTE@localhost:3306/eventario"
NODE_ENV="production"
PORT="4000"
HOST="0.0.0.0"
SESSION_TTL_HOURS="12"
COOKIE_SECURE="false"
LOG_LEVEL="info"
```

Si la contraseña tiene `@ : / ? #`, codificala en porcentaje (`@` pasa a `%40`).

---

## 4. Crear las tablas y el primer usuario

```powershell
npm run db:deploy        # aplica las migraciones
npm run db:seed          # crea los tres salones
npm run bootstrap:admin  # crea el administrador (te pide usuario y contraseña)
```

`bootstrap:admin` es interactivo a propósito: no existe ninguna cuenta por defecto.
Para instalación desatendida acepta variables de entorno:

```powershell
$env:ADMIN_USERNAME='gerente'
$env:ADMIN_DISPLAY_NAME='Gerente'
$env:ADMIN_PASSWORD='...'
npm run bootstrap:admin
```

> `db:deploy` no necesita permisos para crear bases. Si alguna vez corrés
> `npm run db:migrate` (solo en desarrollo), Prisma pide una *shadow database* y el
> usuario `eventario_app` no puede crearla — usá root para eso o dejá `migrate dev`
> para tu máquina de desarrollo.

---

## 5. Compilar y arrancar con PM2

```powershell
npm run build
pm2.cmd start ecosystem.config.cjs
pm2.cmd save
```

`pm2 save` es obligatorio: la tarea programada **PM2 Resurrect** restaura lo que haya
guardado, así que sin ese paso Eventario no vuelve después de un reinicio.

```powershell
pm2.cmd list
pm2.cmd logs eventario --lines 20 --nostream
curl http://localhost:4000/api/health
```

`ecosystem.config.cjs` corre un solo proceso en modo `fork` — nada de cluster, que
solo multiplicaría conexiones contra la misma MariaDB que atiende al casino. Incluye
backoff exponencial y un tope de reintentos, para que una base caída no produzca miles
de reinicios como le pasó a `turnos-backend`.

Operación diaria:

```powershell
pm2.cmd restart eventario
pm2.cmd stop eventario
pm2.cmd logs eventario
pm2.cmd monit
```

## 6. Abrir el puerto en el firewall

```powershell
New-NetFirewallRule -DisplayName "Eventario (HTTP 4000)" `
  -Direction Inbound -Protocol TCP -LocalPort 4000 `
  -Action Allow -Profile Domain,Private
```

`-Profile Domain,Private` deja fuera las redes públicas a propósito.

La IP del servidor es `192.168.1.254`, así que desde cualquier equipo de la red:

```
http://192.168.1.254:4000
```

Conviene fijar esa IP (reserva DHCP o IP estática) para que no cambie.

---

## 7. Programar el respaldo

`scripts\backup-databases.ps1` respalda **todas** las bases del servidor, no solo
`eventario`: las del casino, `turnosdb`, `phpmyadmin` y la propia `eventario`. Además
exporta usuarios y permisos como SQL reejecutable — precisamente lo que faltó el
27/08/2026, cuando `aria_chk` descartó todas las filas de `mysql.db` al "reparar" y
los permisos tuvieron que reconstruirse a mano.

Probalo primero a mano:

```powershell
cd C:\Apps\Eventario
.\scripts\backup-databases.ps1 -DbPassword "TU_PASSWORD_ROOT" -OffsitePath "\\NAS\respaldos\mariadb"
```

Revisá que termine con `Backup completed successfully` y que el `.zip` contenga un
archivo por base más `00-users-and-grants.sql`.

Después programalo (PowerShell **como administrador**):

```powershell
$action  = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument '-NoProfile -ExecutionPolicy Bypass -File "C:\Apps\Eventario\scripts\backup-databases.ps1" -DbPassword "TU_PASSWORD_ROOT" -OffsitePath "\\NAS\respaldos\mariadb"'
```

```powershell
$trigger = New-ScheduledTaskTrigger -Daily -At 4am
```

```powershell
Register-ScheduledTask -TaskName "MariaDB Backup" -Action $action -Trigger $trigger -User "SYSTEM" -RunLevel Highest
```

El script devuelve un código de salida distinto de cero si algo falla, así que el
Programador de tareas muestra el error en "Resultado de la última ejecución" en lugar
de informar éxito silenciosamente. **Revisá esa columna de vez en cuando** — un
respaldo que falla sin que nadie mire es peor que no tener respaldo, porque genera
confianza injustificada.

### Restaurar

Una base concreta:

```powershell
C:\xampp1\mysql\bin\mysql.exe -u root -p datamesas < datamesas.sql
```

Usuarios y permisos:

```powershell
C:\xampp1\mysql\bin\mysql.exe -u root -p < 00-users-and-grants.sql
```

**Probá una restauración al menos una vez**, sobre una base de prueba. Un respaldo que
nunca se restauró es una suposición, no un respaldo:

```powershell
C:\xampp1\mysql\bin\mysql.exe -u root -p -e "CREATE DATABASE prueba_restore CHARACTER SET utf8mb4;"
C:\xampp1\mysql\bin\mysql.exe -u root -p prueba_restore < eventario.sql
```

**Copiá los respaldos fuera del servidor.** Un respaldo en el mismo disco que la base
no protege contra la falla de ese disco — usá `-OffsitePath`.

## 8. Actualizar

```powershell
cd C:\Apps\Eventario
pm2.cmd stop eventario

git pull
npm ci
npm run db:deploy
npm run build

pm2.cmd restart eventario
```

---

## Herramientas para mirar la base

Cualquier cliente de MySQL/MariaDB sirve. **MySQL Workbench funciona** aunque el motor
sea MariaDB: muestra un aviso de "versión no estándar" al conectar, se descarta y el
uso diario (consultas, ver y editar datos, exportar) anda bien. Las secciones de
administración de servidor y el modelado visual sí pueden fallar, porque Oracle dejó
de dar soporte oficial a MariaDB.

Alternativas: **phpMyAdmin** ya viene con XAMPP en `http://localhost/phpmyadmin`, y
**HeidiSQL** es un cliente de Windows liviano hecho específicamente para MariaDB.

> **Mirá, pero no escribas.** La regla de los 30 minutos de limpieza se aplica en la
> aplicación, no en la base. Las restricciones `CHECK` frenan datos con forma inválida,
> pero un `INSERT` hecho a mano desde Workbench o phpMyAdmin **sí puede crear un
> empalme que la aplicación habría rechazado**. Para consultar, cualquier herramienta;
> para modificar reservas, siempre la aplicación.

---

## Postura de seguridad — qué está cubierto y qué no

**Cubierto:**

- Contraseñas con scrypt (memory-hard, salt por usuario, parámetros versionados).
- Sesiones opacas en cookie `httpOnly` + `SameSite=Strict`; en la base solo se guarda
  el hash SHA-256 del token, así que un respaldo robado no da sesiones utilizables.
- Roles admin/staff aplicados en el servidor, no solo escondiendo botones.
- Límite de 10 intentos de login fallidos cada 15 minutos por IP.
- Validación de toda entrada con Zod, y restricciones `CHECK` en la base como última
  línea (formato de fecha y hora, fin posterior al inicio, motivo de cancelación).
- Cabeceras de seguridad vía Helmet (CSP, `nosniff`, `frame-ancestors 'none'`).
- El login no distingue entre "usuario inexistente" y "contraseña incorrecta", ni en el
  mensaje ni en el tiempo de respuesta.
- Las reservas toman un `SELECT ... FOR UPDATE` sobre el rango salón+fecha, de modo que
  dos personas reservando el mismo salón al mismo tiempo no pueden duplicar la reserva.
  Verificado contra MariaDB 10.4 (`npm run test:db`).

**No cubierto — decisiones conscientes:**

- **El tráfico HTTP viaja sin cifrar por la red local.** Se accede por IP, así que no
  hay certificado. Es aceptable en una LAN de confianza y es la razón de
  `COOKIE_SECURE=false`, `hsts` desactivado y `upgradeInsecureRequests: null` en la CSP.
  Las tres cosas se mueven juntas si algún día se agrega TLS.
- **No hay 2FA.** Con pocos usuarios en una red cerrada, no compensa la fricción.
- **`npm audit` reporta 3 vulnerabilidades altas** en `deepmerge-ts`, dependencia del
  CLI de Prisma. Se explotan al parsear un archivo de configuración, lo que exige poder
  escribir archivos en el servidor; no están en el camino de una petición HTTP.

**Fuera del alcance de este proyecto, pero conviene saberlo:**

- XAMPP está documentado por sus propios autores como entorno de **desarrollo**, no de
  producción: por defecto trae el root de MariaDB sin contraseña, phpMyAdmin accesible
  y listados de directorio activos. El servidor está detrás de NAT (IP pública
  `45.5.117.7`, distinta de la local), así que no está expuesto directamente a
  internet, pero conviene confirmar en el router que no haya redirección de puertos
  hacia el 80/443 de esa máquina.

---

## Diagnóstico

| Síntoma | Dónde mirar |
|---|---|
| No arranca | `pm2 logs eventario`; casi siempre es `DATABASE_URL` |
| "Cannot reach MariaDB" | ¿Está corriendo MariaDB en el panel de XAMPP? ¿Puerto 3306? |
| Acentos rotos ("Salón") | La base no es utf8mb4; hay que recrearla y recargar |
| No se puede entrar desde otra PC | Regla de firewall; `HOST` debe ser `0.0.0.0` |
| La sesión se cierra sola | `SESSION_TTL_HOURS`; `COOKIE_SECURE` debe ser `false` en HTTP |
| Cambios no aparecen tras actualizar | ¿Corriste `npm run build` y `pm2 restart eventario`? |

```powershell
pm2.cmd logs eventario
pm2.cmd restart eventario
```
