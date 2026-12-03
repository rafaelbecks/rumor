# Raspberry Pi

La pieza corre en una Raspberry Pi 5 (4 GB): `vision` y el Standalone de RUMOR. El teléfono o la laptop abren la calibración en [http://rumor.luminode.studio:5000](http://rumor.luminode.studio:5000). Hace falta la fuente oficial de 27 W. Una fuente floja corta el audio.

## Qué se enchufa

- Raspberry Pi 5, 4 GB, fuente 27 W, cooler.
- microSD de 32 GB o más.
- Cámara USB (UVC, `/dev/video0`). El código no abre una cámara CSI.
- Placa de sonido USB. La Pi 5 no tiene salida de jack, así que el audio de la pieza sale por esta placa.
- PAM8610, subwoofer y excitadores DAEX25W-8, del lado del audio, no por USB.

La linterna se enciende a mano. No hay Arduino en esta versión de la pieza.

## Qué del repo entra en la Pi

Sí:

- `vision/` — distancia radial. Python, OpenCV y MediaPipe. OSC.
- La app JUCE (`app/`, `src/`, `engines/`) — sintetizador y PaulXStretch.
- `remote/` — la app web de calibración, si el hub corre en la Pi en vez de en luminode.
- `hardware/recipient/` — los modelos que se imprimieron (`recipiente-rumor-imprimir.stl`, `recipiente-extruido.stl`, `recipiente-extruido-print.stl`, `recipiente-extruido-sin-suelo.stl`, más los contornos SVG y las mallas OBJ). No se compilan: ya están en la pieza.
- `scripts/encender.sh` — levanta visión y después RUMOR.
- `config/` — ejemplo de mapeo. El puerto OSC de la visión es 8000.

No:

- `hardware/alcantarilla/` y `hardware/jean-jaures/` — SVG de alcantarilla. No se cortaron ni se usaron.
- `firmware/capacitive-sensor/` y `firmware/ultrasonic-esp32/` — no están en la pieza. La distancia la mide la cámara.
- `vision/processing/` — boceto de Processing. No se ejecuta.

## 1. Sistema

Raspberry Pi Imager: Pi 5, **Raspberry Pi OS 64-bit con escritorio** (no Lite). Hostname `rumor`, Wi-Fi o Ethernet, SSH activado. Primer arranque con HDMI para que termine de expandir la tarjeta.

```bash
ssh <usuario>@rumor.local
sudo apt update && sudo apt full-upgrade -y && sudo reboot
```

Grupos, y volver a entrar por SSH:

```bash
sudo usermod -aG video,audio,dialout,render,input,plugdev "$USER"
```

Swap de 2 GB antes de compilar. En 4 GB, un build ancho de PaulXStretch mata el compilador.

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Paquetes de la app, de la cámara y de Node 20 (el `nodejs` de Bookworm es viejo; la web pide Node ≥ 20):

```bash
sudo apt install -y --no-install-recommends \
  git cmake ninja-build pkg-config build-essential \
  libasound2-dev libfreetype6-dev \
  libx11-dev libxcomposite-dev libxcursor-dev libxext-dev \
  libxinerama-dev libxrandr-dev libxrender-dev \
  libgl1-mesa-dev libcurl4-openssl-dev libssl-dev \
  libgtk-3-dev libwebkit2gtk-4.1-dev \
  python3 python3-venv python3-pip \
  libgl1 libglib2.0-0 v4l-utils alsa-utils \
  curl ca-certificates

curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

## 2. Código y build

```bash
git clone https://github.com/rafaelbecks/rumor.git ~/rumor
cd ~/rumor
cmake -B build -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DRUMOR_WITH_PAULXSTRETCH=ON \
  -DRUMOR_BUILD_PLUGIN=ON \
  -DRUMOR_BUILD_TESTS=OFF
cmake --build build --target Rumor_Standalone -j2
```

El binario queda en `build/Rumor_artefacts/Release/Standalone/RUMOR`. JUCE se descarga a `deps/` la primera vez.

Visión:

```bash
cd ~/rumor/vision
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
```

Si `mediapipe` no tiene rueda para esta Pi, dejá el modo blob en `config.yaml` (`tracking.mode: "blob"`) e instalá solo `opencv-python`, `python-osc`, `numpy` y `PyYAML`.

`aplay -l` tiene que mostrar la placa USB. `v4l2-ctl --list-devices` tiene que mostrar la cámara.

## 3. Encender

Escritorio iniciado. Desde SSH, si hace falta ventana:

```bash
export DISPLAY=:0
export XDG_RUNTIME_DIR=/run/user/$(id -u)
export WAYLAND_DISPLAY=wayland-0
```

```bash
cd ~/rumor
./scripts/encender.sh
```

Eso prende `vision` en headless y después RUMOR. En la ventana de audio: placa USB, 48000 Hz, buffer 256 o 512. Puerto OSC **8000**.

Calibración de la cámara, una vez, en el escritorio:

```bash
cd ~/rumor/vision
source .venv/bin/activate
python main.py --debug-gui
```

Clic izquierdo marca el centro del recipiente. `B` reinicia el fondo. `S` guarda `config.yaml`. `Q` cierra.

La web de parámetros es [http://rumor.luminode.studio:5000](http://rumor.luminode.studio:5000). Para un hub en la propia Pi: `cd ~/rumor/remote && npm ci && PORT=5000 HOST=0.0.0.0 npm start`, y en RUMOR la URL `ws://127.0.0.1:5000`.

Apagado y la lista de fallos están en el [README](../README.md).
