# RUMOR

Instalación de sonido, agua y luz. Una cámara USB mide la distancia radial de quien se acerca a un recipiente impreso en 3D con agua. En la Raspberry Pi, `vision` manda esa distancia por OSC a la app JUCE, que la convierte en síntesis y en estiramiento espectral ([PaulXStretch](https://github.com/essej/paulxstretch)). El audio sale por una placa USB, se amplifica y mueve excitadores impermeables pegados al recipiente, además de un subwoofer. Una linterna ilumina la pieza. La calibración de parámetros es la app web.

---

## 2. Funcionamiento técnico

La cámara mira la zona alrededor del recipiente. `vision` (Python, OpenCV y MediaPipe) separa a las personas del fondo, ignora el objeto del centro con una máscara y calcula qué tan cerca está el cuerpo más próximo. Esa distancia, entre un radio exterior y uno interior, se normaliza de `0.0` a `1.0`, pasa por una curva y se envía por OSC a `127.0.0.1:8000` (`/installation/closest/curve` y las direcciones vecinas).

RUMOR, la app JUCE en la misma Pi, escucha ese OSC y lo reparte en dos motores: el sintetizador armónico, que alimenta los excitadores y hace vibrar el agua, y PaulXStretch, embebido, que estira el espectro hacia la sala. La salida de audio de la placa USB (jack 3,5 mm) entra al amplificador estéreo PAM8610. Un canal va al subwoofer y el otro a los excitadores Dayton **DAEX25W-8** (25 mm, 10 W, 8 Ω, impermeables) sobre el recipiente. La linterna de alta potencia es la luz de la pieza y se enciende aparte.

Los parámetros, presets y el puerto OSC se ajustan desde la app web (`remote/`, Node.js y Socket.IO) en [http://rumor.luminode.studio:5000](http://rumor.luminode.studio:5000). Esa página es también la verificación de sensores y actuadores: muestra la lectura OSC y permite mover el sintetizador y PaulXStretch.

Simulador de la pieza en Three.js: [https://rumor-simulacion.netlify.app/](https://rumor-simulacion.netlify.app/).

Esquema de conexión y de la electrónica: [docs/rumor-sistema.png](docs/rumor-sistema.png) (fuente editable [docs/rumor-sistema.svg](docs/rumor-sistema.svg)).

![Esquema de conexión de RUMOR](docs/rumor-sistema.png)

La placa de amplificación de cuatro salidas mono está en [hardware/ampli/RUMOR-AMPLI-correcion_pcb.png](hardware/ampli/RUMOR-AMPLI-correcion_pcb.png) (Fritzing [hardware/ampli/RUMOR-AMPLI-correcion.fzz](hardware/ampli/RUMOR-AMPLI-correcion.fzz)). Dos PAM8403, rotulados en la placa como PAM 8405 y PAM 8406, toman AUDIO IN1 y AUDIO IN2 y los separan en Parlante1, Parlante2, Parlante3 y Parlante5. Cada salida tiene su volumen (VOL L1 a VOL L4). La alimentación entra por POWER IN1.

![Amplificador de cuatro salidas mono](hardware/ampli/RUMOR-AMPLI-correcion_pcb.png)

---

## 3. Qué del repositorio se usó


| En la pieza                | Qué es                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vision/`                  | Cámara USB y distancia radial. MediaPipe + blobs. OSC.                                                                                                                                                                                                                                                                                                                            |
| `app/`, `src/`, `engines/` | App JUCE: sintetizador, PaulXStretch, mapeo OSC.                                                                                                                                                                                                                                                                                                                                  |
| `remote/`                  | App web de calibración (Socket.IO).                                                                                                                                                                                                                                                                                                                                               |
| `hardware/recipient/`      | Modelos que se imprimieron. STL de impresión: `recipiente-rumor-imprimir.stl`, `recipiente-extruido.stl`, `recipiente-extruido-print.stl`, `recipiente-extruido-sin-suelo.stl`. Contornos y mallas de origen: `recipiente-contorno.svg`, `recipiente-contorno-sin-suelo.svg`, `recipiente-contorno-sin-suelo-uniforme.svg`, `recipiente-circulo.obj`, `recipiente-editado-2.obj`. |
| `hardware/ampli/`          | Placa de amplificación de cuatro salidas mono. PCB: `RUMOR-AMPLI-correcion_pcb.png`. Fritzing: `RUMOR-AMPLI-correcion.fzz`.                                                                                                                                                                                                                                                        |
| `config/`                  | Ejemplo de mapeo y de puerto OSC.                                                                                                                                                                                                                                                                                                                                                 |
| `scripts/encender.sh`      | Enciende visión y después RUMOR.                                                                                                                                                                                                                                                                                                                                                  |


No forman parte de la pieza montada: los SVG de alcantarilla en `hardware/alcantarilla/` y `hardware/jean-jaures/` (no se fabricaron ni se instalaron), el sketch capacitivo de `firmware/capacitive-sensor/` y el ultrasonido de `firmware/ultrasonic-esp32/`. El tracker de Processing dentro de `vision/processing/` tampoco: corre el `main.py` de Python.

Puesta en marcha de la Pi: [docs/raspberry-pi.md](docs/raspberry-pi.md).

---

## 4. Encendido y apagado

### Encendido

1. Recipiente con agua en su lugar. Excitadores pegados y secos por fuera. Linterna apuntada, todavía apagada.
2. PAM8610 y subwoofer alimentados, volumen al mínimo.
3. En la Pi: fuente oficial, cámara USB, placa de sonido USB.
4. En el escritorio de la Pi (o por SSH con el escritorio ya abierto):

```bash
cd ~/rumor
./scripts/encender.sh
```

El script activa el venv de `vision`, lanza `python main.py --headless` y después abre RUMOR.

1. En la ventana de RUMOR, ajustes de audio: la **placa USB**, 48000 Hz, buffer 256 o 512. La Pi 5 no tiene salida de jack: sin esa placa no hay audio.
2. Puerto OSC de RUMOR en **8000**, el mismo que `vision/config.yaml`.
3. Abrí [http://rumor.luminode.studio:5000](http://rumor.luminode.studio:5000), vinculá el equipo y comprobá que la lectura de proximidad se mueve al acercarte. Subí el volumen del PAM8610 hasta que el agua responda sin distorsión. Encendé la linterna.

La primera vez, la cámara se calibra con ventana: `python main.py --debug-gui` dentro del venv (clic para el centro, `S` guarda, `B` reinicia el fondo).

### Apagado

1. Bajá el volumen del PAM8610.
2. Cerrá la ventana de RUMOR. El script corta también la visión.
3. Apagá la linterna, el amplificador y el subwoofer.
4. En la Pi: `sudo shutdown -h now`. Esperá a que se apague y recién ahí cortá la fuente.

No desconectes la placa de sonido ni los excitadores con el amplificador alto.

---

## 5. Errores, y cómo seguir


| Qué pasa                                                           | Qué hacer                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| No hay sonido.                                                     | La Raspberry Pi 5 no tiene salida de jack: el audio sale por la placa USB. En las opciones de sonido de JUCE elegí esa interfaz. Si no aparece, en `alsamixer` (F6) comprobá que la Pi la reconoce.                                                          |
| Suena un solo lado, o el excitador y el subwoofer quedan cruzados. | El paneo cambia según cómo se conectó la placa y los cables de parlante al PAM8610. En el módulo de salida de la app JUCE se puede panear para elegir el canal.                                                                                              |
| La cámara no abre.                                                 | `v4l2-ctl --list-devices`. El usuario tiene que estar en el grupo `video`. Cable de datos, no solo de carga.                                                                                                                                                 |
| MediaPipe no instala en la Pi, o la Pi se va a swap.               | En `vision/config.yaml`, `tracking.mode: "blob"`. El radial sigue funcionando sin pose.                                                                                                                                                                      |
| La web de calibración no vincula.                                  | La URL en RUMOR es `http://rumor.luminode.studio:5000`. Misma red. Si el hub es local: `cd remote && npm start` y `ws://<ip-de-la-pi>:5000`. También hay una versión desplegada en [https://rumor-remote.onrender.com/](https://rumor-remote.onrender.com/). |
| El agua no se mueve y el subwoofer sí.                             | Canal del PAM8610 hacia los DAEX25W-8, no hacia otro parlante. Volumen bajo: los excitadores saturan si se los empuja. Subir el parámetro timbre (agrega armónicos) también ayuda cuando el gain es muy bajo.                                                |


El log de la visión, mientras el script está corriendo, es `/tmp/rumor-vision.log`.

---

## 6. Verificar sensores y actuadores

La verificación es la app web de calibración, ya en el repo (`remote/`):

[http://rumor.luminode.studio:5000](http://rumor.luminode.studio:5000)

También está desplegada en [https://rumor-remote.onrender.com/](https://rumor-remote.onrender.com/).

Con RUMOR vinculado se lee el OSC de la cámara (la distancia radial tiene que cambiar al acercarse) y se puede prender y mover el sintetizador y PaulXStretch. Eso alcanza para oír excitadores y subwoofer por separado, bajando un motor y subiendo el otro.

Para ver la cámara en sí, una vez, con el venv activo:

```bash
cd vision
source .venv/bin/activate
python main.py --debug-gui
```

---

## Descargas

<!-- RUMOR_DOWNLOADS:START -->




| Plataforma                        | Descarga                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **macOS**                         | *pending* (not in this build)                                                                                    |
| **Windows**                       | [RUMOR-windows.zip](https://github.com/rafaelbecks/rumor/releases/latest/download/RUMOR-windows.zip)             |
| **Linux (Raspberry Pi, aarch64)** | [RUMOR-linux-aarch64.zip](https://github.com/rafaelbecks/rumor/releases/latest/download/RUMOR-linux-aarch64.zip) |


Última publicación: `2026-11-13` · commit `[ce333c0](https://github.com/rafaelbecks/rumor/commit/ce333c00d7b4aaa5c93e8aadbe3e7dbe046f6f2f)` · [CI run](https://github.com/rafaelbecks/rumor/actions/runs/43522010032)

También en [Releases → Latest](https://github.com/rafaelbecks/rumor/releases/latest).
<!-- RUMOR_DOWNLOADS:END -->



Compilar en la Pi está en [docs/raspberry-pi.md](docs/raspberry-pi.md). En Mac: `./scripts/build-mac.sh`.