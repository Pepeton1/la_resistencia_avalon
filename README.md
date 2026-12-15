# AVALON — Tablero Digital

Adaptación digital presencial de **La Resistencia: Ávalon** diseñada para jugar en grupo usando una **Smart TV** como tablero central y los **celulares** de 5 a 10 jugadores como controles secretos en tiempo real mediante **Node.js + Express + WebSockets**.

## Características principales

- **Smart TV + Celulares en tiempo real**: Conexión por WebSocket con reconexión automática al desbloquear el celular, Wake Lock de pantalla y aviso discreto en TV si algún jugador pierde señal.
- **Acceso directo con Código QR**: Al crear sala en la Smart TV se genera un QR que dirige directo a la partida sin pedir contraseña (y también código + clave manual).
- **Reglas configurables**:
  - Roles estándar y roles especiales (*Percival, Morgana, Mordred, Oberón*) con validación automática de cupos.
  - Regla de **2 fracasos** configurable entre **Reglamento Oficial** (solo 4.ª gesta en 7+ jugadores) y **Variante 4.ª y 5.ª gesta**, cambiando dinámicamente al tablero gráfico correspondiente.
  - **La Dama del Lago** (regla oficial: inicia en el último turno / a la derecha del líder y se activa tras las gestas 2, 3 y 4).
  - **Elección de objetivo o misión** opcional.
- **App Instalable (PWA)**: Lista para instalar en Android, escritorio y modo pantalla completa en iPhone/Safari.
- **Persistencia local ante reinicios**: Guarda instantáneas de partidas activas en `data/rooms-snapshot.json`.

## Despliegue en GitHub y Render

1. Sube este proyecto a un repositorio nuevo en tu cuenta de **GitHub**:
   ```bash
   git init
   git add .
   git commit -m "Avalon Tablero Digital inicial"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/TU_REPOSITORIO.git
   git push -u origin main
   ```
2. En **Render** (<https://render.com>):
   - Crea un **New Web Service** (o usa **New Blueprint** detectando `render.yaml`).
   - Conecta tu repositorio de GitHub.
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Environment Variable**: `NODE_ENV=production`
3. Una vez desplegado, abre la URL en el navegador de tu Smart TV y comparte o escanea el código QR desde los celulares.
