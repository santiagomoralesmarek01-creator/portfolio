// Portada 3D: una red de nodos, como una red neuronal hecha con la bola del recorrido.
// Los nodos llevan los colores de los proyectos y del acento, flotan con un movimiento
// orgánico y cada tanto uno se "dispara": se enciende y manda pulsos de su color a sus
// vecinos, que a veces se disparan también (en cadena, como neuronas). Pasar el mouse cerca
// los despierta; la red gira hacia el mouse con interpolación suave y, al bajar, se contrae.
// Mate y con la misma luz que la entrada y el riel. Se pausa fuera de pantalla, usa pixel
// ratio ≤ 2 y con "reducir movimiento" queda quieta. En el celular y en pantallas táctiles no
// se carga three.js: se muestra una imagen fija de la misma red (img/red-clara.webp y red-oscura.webp).

const raiz = document.documentElement;
const hero = document.querySelector(".hero");
const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
const celular = matchMedia("(max-width: 719px)").matches;
const liviano = matchMedia("(max-width: 719px), (pointer: coarse)").matches;
const conMouse = matchMedia("(hover: hover) and (pointer: fine)").matches;

const PROYECTOS = ["--carta", "--amano", "--miti", "--colchon", "--vitrina"];
const N = celular ? 26 : 48; // nodos en total
const VECINOS = 3; // líneas por nodo, hacia sus más cercanos
const PULSOS = celular ? 24 : 48; // pulsos que pueden viajar a la vez

const lerp = (a, b, t) => a + (b - a) * t;
const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (t) => t * t * (3 - 2 * t);

// Números pseudoaleatorios con semilla: la red tiene siempre la misma forma.
let semilla = 7;
const azar = () => ((semilla = (semilla * 16807) % 2147483647) - 1) / 2147483646;

// Lugar de la red: el espacio libre a la derecha de "Marek" (medido en la página), así nunca
// tapa el nombre, la bajada ni el índice. Devuelve centro y diámetro en px dentro de la portada.
function zona() {
  const caja = hero.getBoundingClientRect();
  const em = hero.querySelector(".hero-name em")?.getBoundingClientRect();
  if (!em) return null;
  const ancho = hero.clientWidth;
  const grilla = hero.querySelector(".hero-grid")?.getBoundingClientRect();
  const bajada = hero.querySelector(".hero-lead")?.getBoundingClientRect();
  const margen = Math.max(16, ancho * 0.03);
  const x0 = em.right - caja.left + margen;
  const x1 = ancho - margen;
  // En pantallas anchas va entre "Marek" y el índice; en el celular, entre "Marek" y la bajada.
  // (Arranca un poco por debajo del renglón de arriba para no tocar las letras que bajan.)
  const y0 = em.top + em.height * 0.2 - caja.top;
  const y1 = (ancho >= 900 && grilla ? grilla.top : bajada ? bajada.top : em.bottom) - caja.top - margen * 0.5;
  // La red entra entera en ese espacio, sin pasarse ni un poco.
  const diametro = Math.max(70, Math.min(x1 - x0, y1 - y0, 420));
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, diametro };
}

// Textura de un círculo suave, para que los pulsos sean puntos redondos.
function circulo(T) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, "#fff");
  d.addColorStop(0.55, "#fff");
  d.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = d;
  g.beginPath();
  g.arc(32, 32, 32, 0, Math.PI * 2);
  g.fill();
  return new T.CanvasTexture(c);
}

// Versión liviana: la imagen de la red, en el mismo lugar.
function imagenFija() {
  const caja = document.createElement("div");
  caja.className = "hero-3d hero-red";
  caja.setAttribute("aria-hidden", "true");
  caja.innerHTML =
    '<img class="clara" src="img/red-clara.webp" alt="" width="600" height="600" decoding="async" fetchpriority="low" />' +
    '<img class="oscura" src="img/red-oscura.webp" alt="" width="600" height="600" decoding="async" fetchpriority="low" />';
  hero.prepend(caja);
  const ubicar = () => {
    const z = zona();
    if (!z) return;
    Object.assign(caja.style, {
      left: `${z.cx - z.diametro / 2}px`,
      top: `${z.cy - z.diametro / 2}px`,
      width: `${z.diametro}px`,
      height: `${z.diametro}px`,
    });
  };
  ubicar();
  new ResizeObserver(ubicar).observe(hero);
  document.fonts?.ready.then(ubicar);
  raiz.classList.add("hero-con-3d");
}

async function iniciar() {
  const T = await import("./vendor/three.min.js");
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  } catch {
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, celular ? 1.5 : 2));
  const lienzo = renderer.domElement;
  lienzo.className = "hero-3d";
  lienzo.setAttribute("aria-hidden", "true");
  hero.prepend(lienzo);

  const escena = new T.Scene();
  const camara = new T.PerspectiveCamera(32, 1, 0.1, 100);
  camara.position.set(0, 0, 9);

  // La misma luz suave que la entrada y la bola del riel.
  escena.add(new T.HemisphereLight(0xffffff, 0x8a8478, 1.5));
  const luz = new T.DirectionalLight(0xffffff, 1.3);
  luz.position.set(-2, 3, 4);
  escena.add(luz);
  const contraluz = new T.DirectionalLight(0xffffff, 0.35);
  contraluz.position.set(3, -2, 1);
  escena.add(contraluz);

  const red = new T.Group();
  escena.add(red);

  // Posiciones base: una esfera de Fibonacci con algo de ruido; el nodo 0 es el centro.
  const base = [new T.Vector3(0, 0, 0)];
  for (let i = 1; i < N; i++) {
    const k = i / (N - 1);
    const y = 1 - 2 * k;
    const r = Math.sqrt(1 - y * y);
    const fi = i * 2.399963;
    const radio = 1.7 + azar() * 0.9;
    base.push(new T.Vector3(Math.cos(fi) * r * radio, y * radio * 0.9, Math.sin(fi) * r * radio));
  }
  const tam = base.map((_, i) => (i === 0 ? 0.26 : i <= PROYECTOS.length ? 0.15 : 0.055 + azar() * 0.05));
  const fase = base.map(() => azar() * Math.PI * 2);
  const actual = base.map((v) => v.clone()); // posición dibujada (con mouse y scroll)
  const fuego = base.map(() => 0); // 1 cuando el nodo se dispara; se apaga solo
  // Frecuencias propias de cada nodo: el movimiento no se repite ni va al unísono.
  const ondas = base.map(() => [0.35 + azar() * 0.5, 0.3 + azar() * 0.5, 0.25 + azar() * 0.45]);

  // Líneas hacia los vecinos más cercanos, sin repetir.
  const pares = [];
  const vistos = new Set();
  base.forEach((a, i) => {
    base
      .map((b, j) => [j, a.distanceTo(b)])
      .filter(([j]) => j !== i)
      .sort((x, y) => x[1] - y[1])
      .slice(0, VECINOS)
      .forEach(([j]) => {
        const clave = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (!vistos.has(clave)) {
          vistos.add(clave);
          pares.push([i, j]);
        }
      });
  });
  // El centro se une a los nodos de proyecto: la red sale de la bola.
  for (let p = 1; p <= PROYECTOS.length; p++) pares.push([0, p]);
  const vecinos = base.map(() => []);
  pares.forEach(([a, b]) => {
    vecinos[a].push(b);
    vecinos[b].push(a);
  });

  // Nodos: una sola malla instanciada, mate.
  const nodos = new T.InstancedMesh(
    new T.SphereGeometry(1, celular ? 20 : 32, celular ? 14 : 24),
    new T.MeshPhysicalMaterial({ roughness: 0.75 }),
    N
  );
  red.add(nodos);
  const molde = new T.Object3D();

  // Líneas con el color de cada punta: se encienden cuando sus nodos se disparan.
  const posLineas = new Float32Array(pares.length * 6);
  const colLineas = new Float32Array(pares.length * 6);
  const lineas = new T.LineSegments(
    new T.BufferGeometry()
      .setAttribute("position", new T.BufferAttribute(posLineas, 3))
      .setAttribute("color", new T.BufferAttribute(colLineas, 3)),
    new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false })
  );
  red.add(lineas);

  // Pulsos: puntos de color que viajan por las líneas cuando un nodo se dispara.
  const posPulsos = new Float32Array(PULSOS * 3).fill(999);
  const colPulsos = new Float32Array(PULSOS * 3);
  const pulsos = new T.Points(
    new T.BufferGeometry()
      .setAttribute("position", new T.BufferAttribute(posPulsos, 3))
      .setAttribute("color", new T.BufferAttribute(colPulsos, 3)),
    new T.PointsMaterial({ size: celular ? 0.16 : 0.14, map: circulo(T), vertexColors: true, alphaTest: 0.1, transparent: true, depthWrite: false })
  );
  red.add(pulsos);
  const viajes = Array.from({ length: PULSOS }, () => ({ activo: false, de: 0, a: 0, t: 0, vel: 1, nivel: 0 }));

  // Disparar un nodo: se enciende y manda un pulso a cada vecino.
  function disparar(i, nivel = 0) {
    fuego[i] = 1;
    for (const j of vecinos[i]) {
      const v = viajes.find((x) => !x.activo);
      if (!v) break;
      Object.assign(v, { activo: true, de: i, a: j, t: 0, vel: 1.1 + azar() * 0.9, nivel });
    }
  }

  // Colores desde las variables de la página (cambian con el tema), un poco más saturados:
  // el centro con el acento, un nodo por proyecto y el resto repartido entre todos esos
  // colores, con algunos en tinta para que respire.
  const PALETA = ["--hi", ...PROYECTOS];
  const colorBase = base.map(() => new T.Color());
  const blanco = new T.Color(0xffffff);
  const color = new T.Color();
  const hsl = {};
  function pintarColores() {
    const css = getComputedStyle(raiz);
    const leer = (v) => css.getPropertyValue(v).trim();
    for (let i = 0; i < N; i++) {
      const v = i === 0 ? "--hi" : i <= PROYECTOS.length ? PROYECTOS[i - 1] : i % 4 === 0 ? "--ink-soft" : PALETA[(i * 7) % PALETA.length];
      colorBase[i].setStyle(leer(v) || "#777");
      if (v !== "--ink-soft") {
        colorBase[i].getHSL(hsl);
        colorBase[i].setHSL(hsl.h, Math.min(1, hsl.s * 1.2 + 0.08), limitar(hsl.l * 1.2, 0.38, 0.66));
      }
    }
  }
  pintarColores();
  new MutationObserver(pintarColores).observe(raiz, { attributes: true, attributeFilter: ["data-tema"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", pintarColores);

  // Tamaño y lugar: el lienzo cubre la portada, pero la red se ubica en el espacio libre a la
  // derecha de "Marek" (medido en la página), así nunca tapa el nombre, la bajada ni el índice.
  let ancho = 1;
  let alto = 1;
  let escala = 1;
  // Radio de la red en sus unidades, contando el tamaño de los nodos, la respiración y que los
  // nodos más cercanos a la cámara se ven más grandes por la perspectiva.
  const RADIO_RED = 3.5;
  function medir() {
    ancho = hero.clientWidth;
    alto = hero.clientHeight;
    renderer.setSize(ancho, alto, false);
    camara.aspect = ancho / alto;
    camara.updateProjectionMatrix();
    const porPx = (2 * camara.position.z * Math.tan((camara.fov * Math.PI) / 360)) / alto;

    const z = zona();
    if (!z) return;
    const { cx, cy, diametro } = z;
    escala = ((diametro / 2) * porPx) / RADIO_RED;
    red.position.set((cx - ancho / 2) * porPx, -(cy - alto / 2) * porPx, 0);
    pedir();
  }
  // Las tipografías cambian el ancho de "Marek" cuando terminan de cargar.
  document.fonts?.ready.then(medir);
  new ResizeObserver(medir).observe(hero);

  // Mouse en coordenadas de -1 a 1 dentro de la portada.
  const mouse = { x: 0, y: 0, ox: 0, oy: 0, dentro: false };
  if (conMouse && !quieto) {
    hero.addEventListener("pointermove", (ev) => {
      const r = hero.getBoundingClientRect();
      mouse.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
      mouse.y = -(((ev.clientY - r.top) / r.height) * 2 - 1);
      mouse.dentro = true;
      pedir();
    });
    hero.addEventListener("pointerleave", () => {
      mouse.x = mouse.y = 0;
      mouse.dentro = false;
    });
  }

  // Punto del mouse dentro de la red (para atraer los nodos cercanos).
  const rayo = new T.Raycaster();
  const ndc = new T.Vector2();
  const plano = new T.Plane(new T.Vector3(0, 0, 1), 0);
  const puntoMouse = new T.Vector3();
  const tmp = new T.Vector3();

  let visible = true;
  let corriendo = false;
  let tAnterior = 0;
  let rotY = 0;
  let giroX = 0;
  let giroY = 0;
  let contraccion = 0;
  let reloj = 0.3; // cuánto falta para el próximo disparo espontáneo
  // Color del fondo (para que las líneas apagadas se mezclen con el papel).
  const fondo = new T.Color();
  const leerFondo = () => fondo.setStyle(getComputedStyle(raiz).getPropertyValue("--paper").trim() || "#f4f0e8");
  leerFondo();
  new MutationObserver(leerFondo).observe(raiz, { attributes: true, attributeFilter: ["data-tema"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", leerFondo);

  function cuadro(ahora) {
    corriendo = false;
    const dt = Math.min(0.05, (ahora - (tAnterior || ahora)) / 1000);
    tAnterior = ahora;
    const t = ahora / 1000;

    // Scroll: a medida que la portada sale, la red se contrae en una bola.
    const salida = limitar(scrollY / Math.max(1, alto * 0.85));
    contraccion = quieto ? salida : lerp(contraccion, salida, 0.12);
    const c = suave(contraccion);

    // Giro lento propio + seguir al mouse con lerp.
    mouse.ox = lerp(mouse.ox, mouse.x, 0.06);
    mouse.oy = lerp(mouse.oy, mouse.y, 0.06);
    if (!quieto) rotY += dt * 0.12;
    giroY = lerp(giroY, mouse.ox * 0.55, 0.06);
    giroX = lerp(giroX, -mouse.oy * 0.35, 0.06);
    red.rotation.set(giroX, rotY + giroY + c * 1.2, 0);
    red.scale.setScalar(escala * (1 - c * 0.45));

    // Dónde está el mouse dentro de la red (en sus coordenadas).
    let atraer = 0;
    if (mouse.dentro) {
      ndc.set(mouse.ox, mouse.oy);
      rayo.setFromCamera(ndc, camara);
      if (rayo.ray.intersectPlane(plano, puntoMouse)) {
        red.worldToLocal(puntoMouse);
        // Si el mouse está fuera de la red (por ejemplo sobre el índice), los nodos van hacia el
        // borde más cercano pero sin salirse: la red nunca tapa el texto.
        if (puntoMouse.length() > 2.4) puntoMouse.setLength(2.4);
        atraer = 1;
      }
    }

    // Disparos: uno cada tanto por su cuenta, y los nodos cerca del mouse se despiertan.
    if (!quieto) {
      reloj -= dt;
      if (reloj <= 0) {
        disparar(Math.floor(azar() * N));
        reloj = 0.45 + azar() * 0.8;
      }
    }

    // Toda la red respira (se agranda y achica apenas) y cada nodo flota con su propio ritmo.
    const respira = quieto ? 1 : 1 + Math.sin(t * 0.8) * 0.035;
    for (let i = 0; i < N; i++) {
      const b = base[i];
      const [f1, f2, f3] = ondas[i];
      const amp = i === 0 ? 0.05 : 0.2;
      tmp.set(
        b.x * respira + (Math.sin(t * f1 + fase[i]) + Math.sin(t * f2 * 1.7 + fase[i] * 2) * 0.4) * amp,
        b.y * respira + (Math.cos(t * f2 + fase[i]) + Math.sin(t * f3 * 1.3 + fase[i]) * 0.4) * amp,
        b.z * respira + Math.sin(t * f3 + fase[i] * 1.3) * amp
      );
      if (!quieto && atraer && i !== 0 && fuego[i] < 0.1 && tmp.distanceTo(puntoMouse) < 0.7 && azar() < 0.05) disparar(i);
      fuego[i] *= Math.exp(-dt * 2.6);
      // Los nodos cerca del mouse se le acercan.
      if (atraer && i !== 0) {
        const d = tmp.distanceTo(puntoMouse);
        const fuerza = Math.max(0, 1 - d / 1.6) * 0.35;
        tmp.lerp(puntoMouse, fuerza);
      }
      // Al bajar, todo va hacia el centro.
      tmp.multiplyScalar(1 - c);
      actual[i].lerp(tmp, quieto ? 1 : 0.12);

      const s = (i === 0 ? tam[0] * (1 + c * 1.4) : tam[i] * (1 - c * 0.9)) * (1 + 0.7 * fuego[i]);
      // Al dispararse el nodo se aclara un momento.
      color.copy(colorBase[i]).lerp(blanco, 0.45 * fuego[i]);
      nodos.setColorAt(i, color);
      molde.position.copy(actual[i]);
      molde.scale.setScalar(Math.max(0.0001, s));
      molde.updateMatrix();
      nodos.setMatrixAt(i, molde.matrix);
    }
    nodos.instanceMatrix.needsUpdate = true;
    nodos.instanceColor.needsUpdate = true;

    // Líneas: color de cada punta, más intenso si alguna está encendida.
    pares.forEach(([a, b], k) => {
      const pa = actual[a];
      const pb = actual[b];
      posLineas.set([pa.x, pa.y, pa.z, pb.x, pb.y, pb.z], k * 6);
      const ca = colorBase[a];
      const cb = colorBase[b];
      const luzA = 0.35 + 0.65 * fuego[a];
      const luzB = 0.35 + 0.65 * fuego[b];
      colLineas.set([ca.r * luzA + (1 - luzA) * fondo.r, ca.g * luzA + (1 - luzA) * fondo.g, ca.b * luzA + (1 - luzA) * fondo.b,
        cb.r * luzB + (1 - luzB) * fondo.r, cb.g * luzB + (1 - luzB) * fondo.g, cb.b * luzB + (1 - luzB) * fondo.b], k * 6);
    });
    lineas.geometry.attributes.position.needsUpdate = true;
    lineas.geometry.attributes.color.needsUpdate = true;
    lineas.material.opacity = 0.75 * (1 - c);

    // Pulsos: viajan de un nodo a su vecino; al llegar, a veces lo disparan (en cadena).
    viajes.forEach((v, k) => {
      if (!v.activo) {
        posPulsos[k * 3 + 2] = 999;
        return;
      }
      if (!quieto) v.t += dt * v.vel;
      if (v.t >= 1) {
        v.activo = false;
        if (v.nivel < 3 && azar() < 0.4) disparar(v.a, v.nivel + 1);
        posPulsos[k * 3 + 2] = 999;
        return;
      }
      tmp.copy(actual[v.de]).lerp(actual[v.a], v.t);
      posPulsos.set([tmp.x, tmp.y, tmp.z], k * 3);
      color.copy(colorBase[v.de]).lerp(colorBase[v.a], v.t);
      colPulsos.set([color.r, color.g, color.b], k * 3);
    });
    pulsos.geometry.attributes.position.needsUpdate = true;
    pulsos.geometry.attributes.color.needsUpdate = true;
    pulsos.material.opacity = 1 - c;

    renderer.render(escena, camara);
    // Con "reducir movimiento" sólo se dibuja cuando algo cambia (scroll o tamaño).
    if (!quieto && visible) pedir();
  }

  function pedir() {
    if (!corriendo && visible) {
      corriendo = true;
      requestAnimationFrame(cuadro);
    }
  }

  // Pausa cuando la portada no se ve.
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) pedir();
  }).observe(hero);
  if (quieto) addEventListener("scroll", pedir, { passive: true });

  medir();
  raiz.classList.add("hero-con-3d");
}

// Se carga después de la entrada (o de la página), para no competir con lo importante.
if (hero) {
  const arrancar = () => (liviano ? imagenFija() : (window.requestIdleCallback ?? setTimeout)(() => iniciar().catch(() => {})));
  const esperarEntrada = () => {
    if (!raiz.classList.contains("con-intro")) return arrancar();
    const obs = new MutationObserver(() => {
      if (raiz.classList.contains("intro-fin") || !raiz.classList.contains("con-intro")) {
        obs.disconnect();
        arrancar();
      }
    });
    obs.observe(raiz, { attributes: true, attributeFilter: ["class"] });
  };
  if (document.readyState === "complete") esperarEntrada();
  else addEventListener("load", esperarEntrada, { once: true });
}
