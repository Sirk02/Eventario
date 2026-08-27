# Despliegue — D'Leña Eventario

Guía para instalar el sistema en el servidor Windows del restaurante, donde ya corre
SQL Server. La aplicación se accede por IP desde la red local.

---

## 1. Requisitos

| Componente | Versión | Nota |
|---|---|---|
| Windows Server / Windows 10+ | — | El mismo equipo donde corre SQL Server |
| Node.js | 20.11 o superior | [nodejs.org](https://nodejs.org) — instalar la versión LTS |
| SQL Server | 2017 o superior | Cualquier edición, incluida Express |
| NSSM | 2.24+ | [nssm.cc/download](https://nssm.cc/download) — para correr como servicio |

Verificá que Node quedó instalado abriendo PowerShell:

```powershell
node --version    # debe imprimir v20.x o superior
```

---

## 2. Preparar la base de datos

Abrí SSMS y ejecutá esto **una sola vez**. Cambiá la contraseña por una larga y
aleatoria.

```sql
CREATE DATABASE eventario;
GO

CREATE LOGIN eventario_app WITH PASSWORD = 'PONE_AQUI_UNA_CONTRASEÑA_LARGA';
GO

USE eventario;
CREATE USER eventario_app FOR LOGIN eventario_app;
ALTER ROLE db_owner ADD MEMBER eventario_app;
GO
```

**No uses `sa`.** Este login solo puede tocar la base `eventario`; si la aplicación
alguna vez se ve comprometida, el resto de las bases del servidor quedan fuera de
alcance.

### Habilitar autenticación de SQL Server

La aplicación se conecta con usuario y contraseña, así que la instancia tiene que
aceptar autenticación de SQL Server. Muchas instalaciones quedan solo en modo Windows
y entonces el login de arriba existe pero **no puede conectarse**.

En SSMS: clic derecho sobre el servidor → **Propiedades** → **Seguridad** →
**Autenticación de servidor** → elegí **Modo de autenticación de SQL Server y de
Windows** → Aceptar.

Ese cambio **requiere reiniciar el servicio de SQL Server**:

```powershell
Restart-Service -Name 'MSSQLSERVER' -Force        # instancia por defecto
# Restart-Service -Name 'MSSQL$SQLEXPRESS' -Force # instancia nombrada
```

### Habilitar TCP/IP

Abrí **SQL Server Configuration Manager** → Configuración de red de SQL Server →
Protocolos de \<TU_INSTANCIA\> → **TCP/IP** → Habilitado. En Propiedades → Direcciones IP →
`IPAll`, confirmá que **Puerto TCP** sea `1433`. Reiniciá el servicio otra vez si lo
cambiaste.

Si usás una instancia nombrada (por ejemplo `SQLEXPRESS`), arrancá también el servicio
**SQL Server Browser**, o usá la variante de `DATABASE_URL` con `instanceName=`.

### Probar la conexión antes de seguir

```powershell
sqlcmd -S localhost -U eventario_app -P "LA_QUE_PUSISTE" -d eventario -Q "SELECT 1"
```

Si esto no devuelve `1`, la aplicación tampoco va a poder conectarse. Resolvelo acá
antes de continuar: es mucho más fácil de diagnosticar que a través del servicio.

---

## 3. Instalar la aplicación

```powershell
# Copiá el código a, por ejemplo, C:\Apps\Eventario
cd C:\Apps\Eventario

npm ci                # instalación completa, incluidas dependencias de desarrollo
npm run db:generate   # genera el cliente Prisma
```

Creá el archivo `.env` copiando `.env.example` y completá `DATABASE_URL` con la
contraseña del paso anterior:

```
DATABASE_URL="sqlserver://localhost:1433;database=eventario;user=eventario_app;password=LA_QUE_PUSISTE;encrypt=true;trustServerCertificate=true"
NODE_ENV="production"
PORT="4000"
HOST="0.0.0.0"
SESSION_TTL_HOURS="12"
COOKIE_SECURE="false"
LOG_LEVEL="info"
```

> **Instalación completa, no `--omit=dev`.** Tres tareas que vas a necesitar en este
> servidor dependen de paquetes de desarrollo: `db:deploy` y `db:generate` usan el CLI
> de Prisma, y `db:seed` y `bootstrap:admin` corren con `tsx`. Como cada actualización
> con cambios de esquema vuelve a necesitar migraciones, conviene dejarlas instaladas
> en lugar de podarlas y reinstalarlas cada vez.

---

## 4. Crear las tablas y el primer usuario

```powershell
npm run db:deploy        # aplica las migraciones
npm run db:seed          # crea los tres salones
npm run bootstrap:admin  # crea el administrador (te pide usuario y contraseña)
```

`bootstrap:admin` es interactivo a propósito: no existe ninguna cuenta por defecto.
Una contraseña conocida escrita en el repositorio es la forma más común en que un
sistema interno termina comprometido.

---

## 5. Compilar e instalar el servicio

```powershell
npm run build

# Instalá NSSM en el PATH, después:
.\scripts\install-service.ps1 -AppRoot "C:\Apps\Eventario"
```

El script configura arranque automático, reinicio ante fallos, apagado ordenado
(15 s para terminar las peticiones en curso) y logs rotativos en `.\logs\`.

Comprobá que levantó:

```powershell
nssm status Eventario
curl http://localhost:4000/api/health
```

---

## 6. Abrir el puerto en el firewall

```powershell
New-NetFirewallRule -DisplayName "Eventario (HTTP 4000)" `
  -Direction Inbound -Protocol TCP -LocalPort 4000 `
  -Action Allow -Profile Domain,Private
```

Notá el `-Profile Domain,Private`: la regla **no** aplica a redes públicas.

Averiguá la IP del servidor con `ipconfig` y probá desde otra máquina:

```
http://192.168.1.50:4000
```

Conviene fijar esa IP (reserva DHCP en el router o IP estática) para que no cambie.

---

## 7. Programar el respaldo

```powershell
$action  = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument '-NoProfile -ExecutionPolicy Bypass -File "C:\Apps\Eventario\scripts\backup-database.ps1"'
$trigger = New-ScheduledTaskTrigger -Daily -At 4am

Register-ScheduledTask -TaskName "Eventario Backup" `
  -Action $action -Trigger $trigger `
  -User "SYSTEM" -RunLevel Highest
```

**Probá una restauración al menos una vez.** Un respaldo que nunca se restauró es una
suposición, no un respaldo. Restaurá sobre una base de prueba:

```sql
RESTORE DATABASE eventario_prueba
FROM DISK = 'C:\Backups\Eventario\eventario-20260101-040000.bak'
WITH MOVE 'eventario'     TO 'C:\Temp\eventario_prueba.mdf',
     MOVE 'eventario_log' TO 'C:\Temp\eventario_prueba_log.ldf';
```

Los respaldos van a `C:\Backups\Eventario` por defecto, se verifican tras escribirse y
se conservan 30 días. **Copiá esa carpeta fuera del servidor** — un respaldo en el
mismo disco que la base no protege contra la falla de ese disco.

---

## 8. Actualizar

```powershell
cd C:\Apps\Eventario
nssm stop Eventario

git pull                # o copiá los archivos nuevos
npm ci
npm run db:deploy       # aplica migraciones nuevas si las hay
npm run build

nssm start Eventario
```

---

## Postura de seguridad — qué está cubierto y qué no

**Cubierto:**

- Contraseñas con scrypt (memory-hard, salt por usuario, parámetros versionados).
- Sesiones opacas en cookie `httpOnly` + `SameSite=Strict`; en la base solo se guarda
  el hash SHA-256 del token, así que un respaldo robado no da sesiones utilizables.
- Roles admin/staff aplicados en el servidor, no solo escondiendo botones.
- Límite de 10 intentos de login fallidos cada 15 minutos por IP.
- Validación de toda entrada con Zod en el servidor, y restricciones `CHECK` en la
  base como última línea.
- Cabeceras de seguridad vía Helmet (CSP, `nosniff`, `frame-ancestors 'none'`).
- El login no distingue entre "usuario inexistente" y "contraseña incorrecta", ni en
  el mensaje ni en el tiempo de respuesta.
- Reservas escritas dentro de transacciones `SERIALIZABLE`, para que dos personas
  reservando el mismo salón a la vez no puedan duplicar la reserva.

**No cubierto — decisiones conscientes:**

- **El tráfico HTTP viaja sin cifrar por la red local.** Se accede por IP, así que no
  hay certificado. Cualquiera con acceso a la red puede leer contraseñas y sesiones
  en tránsito. Es aceptable en una LAN de confianza, y es la razón de `COOKIE_SECURE=false`
  y de que HSTS esté desactivado. **Nunca expongas este puerto a internet así.**
  Si algún día hace falta acceso externo: poné un proxy con TLS delante, y cambiá
  `COOKIE_SECURE=true` y `hsts` en `src/server/app.ts`.
- **No hay 2FA.** Con pocos usuarios en una red cerrada, no compensa la fricción.
- **La conexión a SQL Server usa `trustServerCertificate=true`.** Es correcto mientras
  la base esté en `localhost` — la conexión no sale de la máquina. Si movés la base a
  otro equipo, quitá esa opción e instalá un certificado real.
- **`npm audit` reporta 3 vulnerabilidades altas** en `deepmerge-ts`, dependencia del
  CLI de Prisma. No están en el código que corre al atender peticiones: se explotan al
  parsear un archivo de configuración, lo que exige poder escribir archivos en el
  servidor. Se dejan sin corregir porque el "arreglo" que sugiere npm es bajar Prisma a
  una versión anterior.

---

## Diagnóstico

| Síntoma | Dónde mirar |
|---|---|
| El servicio no arranca | `logs\eventario-error.log`; casi siempre es `DATABASE_URL` |
| "Cannot reach SQL Server" | ¿TCP/IP habilitado? ¿Puerto 1433? ¿Contraseña correcta? |
| No se puede entrar desde otra PC | Regla de firewall; `HOST` debe ser `0.0.0.0` |
| La sesión se cierra sola | `SESSION_TTL_HOURS`; y `COOKIE_SECURE` debe ser `false` en HTTP |
| Cambios no aparecen tras actualizar | ¿Corriste `npm run build` y reiniciaste el servicio? |

```powershell
Get-Content .\logs\eventario.log -Tail 50 -Wait   # logs en vivo
nssm restart Eventario
```
