/* =========================================================
   VideoEduca – Plataforma de Videos Educativos
   Consumo de API REST con Fetch
   ========================================================= */

const API_BASE = "https://backvideo-hpevgdenh7hygvfm.canadacentral-01.azurewebsites.net";

const CLAVE_SESION = "videoeduca_usuario";

let videos = [];
let categorias = [];
let videoActual = null;
let categoriaActiva = "Todas";
let busquedaActual = "";

const usuario = {
    cargado: false,
    carne: null,
    nombre: null,
    correo: null
};

/* =========================================================
   Utilidades
   ========================================================= */

function escapeHtml(texto) {
    const div = document.createElement("div");
    div.textContent = texto ?? "";
    return div.innerHTML;
}

function mostrarToast(mensaje, error = false) {
    const toast = document.getElementById("toast");
    toast.innerText = mensaje;
    toast.classList.toggle("error", error);
    toast.classList.remove("hidden");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.add("hidden"), 2800);
}

async function leerError(respuesta) {
    try {
        const datos = await respuesta.json();
        return datos.mensaje || datos.message || datos.error || `Error (${respuesta.status})`;
    } catch (e) {
        try {
            const texto = await respuesta.text();
            if (texto) return texto;
        } catch (e2) { /* ignorar */ }
        return `Error (${respuesta.status})`;
    }
}

async function peticion(ruta, opciones = {}) {
    const respuesta = await fetch(`${API_BASE}${ruta}`, opciones);
    if (!respuesta.ok) {
        const mensaje = await leerError(respuesta);
        throw new Error(mensaje);
    }
    return respuesta.status === 204 ? null : respuesta.json();
}

function apiGet(ruta) {
    return peticion(ruta);
}

function apiEnviar(ruta, cuerpo) {
    return peticion(ruta, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo)
    });
}

function apiEliminar(ruta) {
    return peticion(ruta, { method: "DELETE" });
}

function estaSesionActiva() {
    return usuario.cargado;
}

function requiereSesion() {
    if (estaSesionActiva()) return true;
    abrirAuth();
    mostrarToast("Debes iniciar sesión para interactuar", true);
    return false;
}

/* =========================================================
   Sesión (localStorage)
   ========================================================= */

function guardarSesion() {
    localStorage.setItem(CLAVE_SESION, JSON.stringify(usuario));
}

function restaurarSesion() {
    try {
        const guardado = JSON.parse(localStorage.getItem(CLAVE_SESION));
        if (guardado && guardado.cargado) {
            Object.assign(usuario, guardado);
        }
    } catch (e) { /* sesión inválida: se ignora */ }
}

/* =========================================================
   Autenticación (SERIE I)
   ========================================================= */

function abrirAuth() {
    document.getElementById("modalAuth").classList.remove("hidden");
    document.getElementById("formLogin").reset();
    document.getElementById("formRegistro").reset();
    limpiarMensajesAuth();
}

function cerrarAuth() {
    document.getElementById("modalAuth").classList.add("hidden");
}

function cambiarTabAuth(tab) {
    const esLogin = tab === "login";
    document.getElementById("tabLogin").classList.toggle("activo", esLogin);
    document.getElementById("tabRegistro").classList.toggle("activo", !esLogin);
    document.getElementById("formLogin").classList.toggle("hidden", !esLogin);
    document.getElementById("formRegistro").classList.toggle("hidden", esLogin);
    limpiarMensajesAuth();
}

function limpiarMensajesAuth() {
    document.getElementById("mensajeLogin").className = "mensaje";
    document.getElementById("mensajeLogin").innerText = "";
    document.getElementById("mensajeRegistro").className = "mensaje";
    document.getElementById("mensajeRegistro").innerText = "";
}

function mostrarMensajeAuth(id, texto, error = true) {
    const el = document.getElementById(id);
    el.className = `mensaje ${error ? "error" : "ok"}`;
    el.innerText = texto;
}

async function iniciarSesion(evento) {
    evento.preventDefault();

    const usuarioTexto = document.getElementById("loginUsuario").value.trim();
    const password = document.getElementById("loginPassword").value.trim();

    if (!usuarioTexto || !password) {
        mostrarMensajeAuth("mensajeLogin", "Ingresa tu usuario y PIN.");
        return;
    }

    const boton = evento.target.querySelector("button");
    boton.disabled = true;

    try {
        const respuesta = await apiEnviar("/api/login", {
            usuario: usuarioTexto,
            password
        });

        const datos = respuesta.estudiante || respuesta;
        usuario.cargado = true;
        usuario.carne = datos.carne;
        usuario.nombre = datos.nombre || datos.estudiante;
        usuario.correo = datos.correo;

        guardarSesion();
        actualizarZonaUsuario();
        cerrarAuth();
        mostrarToast(`¡Bienvenido, ${usuario.nombre}!`);

        if (videoActual) {
            await cargarDetalleVideo(videoActual.id);
        }
        await cargarVideos();
    } catch (error) {
        mostrarMensajeAuth("mensajeLogin", error.message);
    } finally {
        boton.disabled = false;
    }
}

async function registrarEstudiante(evento) {
    evento.preventDefault();

    const carne = document.getElementById("regCarne").value.trim();
    const nombre = document.getElementById("regNombre").value.trim();
    const correo = document.getElementById("regCorreo").value.trim();
    const password = document.getElementById("regPassword").value.trim();

    if (!carne || !nombre || !correo || !password) {
        mostrarMensajeAuth("mensajeRegistro", "Todos los campos son obligatorios.");
        return;
    }

    if (!/^\d{4}-\d{2}-\d{5}$/.test(carne)) {
        mostrarMensajeAuth("mensajeRegistro", "El carné debe tener el formato 0000-00-00000.");
        return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
        mostrarMensajeAuth("mensajeRegistro", "Ingresa un correo con formato válido (usuario@dominio.com).");
        return;
    }

    if (!/^\d+$/.test(password)) {
        mostrarMensajeAuth("mensajeRegistro", "El PIN solo puede contener números (sin letras ni espacios).");
        return;
    }

    const boton = evento.target.querySelector("button");
    boton.disabled = true;

    try {
        await apiEnviar("/api/estudiantes/registrar", {
            carne,
            estudiante: nombre,
            correo,
            password
        });

        mostrarMensajeAuth("mensajeRegistro", "Estudiante registrado correctamente. Ahora inicia sesión.", false);
        document.getElementById("regPassword").value = "";
        cambiarTabAuth("login");
        document.getElementById("loginUsuario").value = carne;
        document.getElementById("loginPassword").focus();
    } catch (error) {
        const mensaje = error.message.toLowerCase();
        const contiene = texto => mensaje.includes(texto);

        if (contiene("carne") || contiene("409") || contiene("conflicto") || contiene("duplicado")) {
            mostrarMensajeAuth("mensajeRegistro", "Ese carné ya está registrado. Usa otro o inicia sesión.");
        } else if (contiene("correo")) {
            mostrarMensajeAuth("mensajeRegistro", "Ese correo ya está registrado. Usa otro o inicia sesión.");
        } else {
            mostrarMensajeAuth("mensajeRegistro", error.message);
        }
    } finally {
        boton.disabled = false;
    }
}

function cerrarSesion() {
    usuario.cargado = false;
    usuario.carne = null;
    usuario.nombre = null;
    usuario.correo = null;
    localStorage.removeItem(CLAVE_SESION);

    actualizarZonaUsuario();
    mostrarToast("Sesión cerrada");

    if (videoActual) {
        cargarDetalleVideo(videoActual.id);
    }
}

function actualizarZonaUsuario() {
    const zona = document.getElementById("zonaUsuario");

    if (estaSesionActiva()) {
        const inicial = (usuario.nombre || "?").trim().charAt(0).toUpperCase();
        zona.innerHTML = `
            <div class="usuario-chip">
                <span class="usuario-avatar">${escapeHtml(inicial)}</span>
                <span class="usuario-datos">
                    <span class="usuario-nombre">${escapeHtml(usuario.nombre)}</span><br>
                    <span class="usuario-carne">${escapeHtml(usuario.carne)}</span>
                </span>
            </div>
            <button class="btn btn-salir" onclick="cerrarSesion()">Salir</button>
        `;
    } else {
        zona.innerHTML = `
            <button class="btn btn-borde" onclick="cambiarTabAuth('login'); abrirAuth()">Iniciar sesión</button>
            <button class="btn btn-acento" onclick="cambiarTabAuth('registro'); abrirAuth()">Registrarse</button>
        `;
    }
}

/* =========================================================
   Catálogo (SERIE II)
   ========================================================= */

async function cargarCategorias() {
    try {
        categorias = await apiGet("/api/videos/categorias");
        renderFiltros();
    } catch (error) {
        mostrarToast(error.message, true);
    }
}

function renderFiltros() {
    const contenedor = document.getElementById("filtrosCategorias");
    const todas = ["Todas", ...categorias];
    contenedor.innerHTML = todas.map(categoria => `
        <button class="chip ${categoria === categoriaActiva ? "activo" : ""}"
                onclick="filtrarPorCategoria('${escapeHtml(categoria).replace(/'/g, "\\'")}')">
            ${escapeHtml(categoria)}
        </button>
    `).join("");
}

async function filtrarPorCategoria(categoria) {
    categoriaActiva = categoria;
    renderFiltros();
    await cargarVideos();
}

function buscarVideos() {
    busquedaActual = document.getElementById("busqueda").value.trim().toLowerCase();
    renderGrilla();
}

async function cargarVideos() {
    const grilla = document.getElementById("grillaVideos");
    grilla.innerHTML = `<div class="cargando">Cargando videos...</div>`;
    document.getElementById("estadoVacio").classList.add("hidden");

    try {
        if (categoriaActiva === "Todas") {
            videos = await apiGet("/api/videos");
        } else {
            videos = await apiGet(`/api/videos/categoria/${encodeURIComponent(categoriaActiva)}`);
        }
    } catch (error) {
        videos = [];
        mostrarToast(error.message, true);
    }

    renderGrilla();
}

function videosFiltrados() {
    if (!busquedaActual) return videos;
    return videos.filter(video =>
        video.titulo.toLowerCase().includes(busquedaActual)
    );
}

function renderGrilla() {
    const lista = videosFiltrados();
    const grilla = document.getElementById("grillaVideos");
    const vacio = document.getElementById("estadoVacio");

    if (lista.length === 0) {
        grilla.innerHTML = "";
        vacio.classList.remove("hidden");
        return;
    }

    vacio.classList.add("hidden");
    grilla.innerHTML = lista.map(video => `
        <article class="card" onclick="abrirVideo(${video.id})">
            <div class="card-poster">
                <img src="${escapeHtml(video.poster)}"
                     alt="${escapeHtml(video.titulo)}"
                     loading="lazy"
                     onerror="this.onerror=null;this.src='https://placehold.co/600x400/1e293b/94a3b8?text=Video';">
                <span class="card-duracion">${escapeHtml(video.duracion)}</span>
                <div class="card-play"><span>▶</span></div>
            </div>
            <div class="card-cuerpo">
                <span class="card-categoria">${escapeHtml(video.categoria)}</span>
                <h3 class="card-titulo">${escapeHtml(video.titulo)}</h3>
                <p class="card-descripcion">${escapeHtml(video.descripcion)}</p>
                <div class="card-pie">
                    <span>❤️ ${video.likes ?? 0}</span>
                    <span>💬 ${video.comentarios ? video.comentarios.length : 0}</span>
                </div>
            </div>
        </article>
    `).join("");
}

/* =========================================================
   Reproductor y detalle (SERIE II y III)
   ========================================================= */

async function abrirVideo(id) {
    document.getElementById("modalVideo").classList.remove("hidden");
    document.getElementById("detalleVideo").innerHTML =
        `<div class="cargando">Cargando video...</div>`;
    await cargarDetalleVideo(id);
}

async function cargarDetalleVideo(id) {
    try {
        videoActual = await apiGet(`/api/videos/${id}`);
        renderDetalle();
    } catch (error) {
        document.getElementById("detalleVideo").innerHTML = "";
        mostrarToast(error.message, true);
    }
}

function cerrarVideo() {
    const video = document.querySelector("#detalleVideo video");
    if (video) video.pause();
    document.getElementById("modalVideo").classList.add("hidden");
    videoActual = null;
}

function usuarioDioLike() {
    if (!estaSesionActiva() || !videoActual) return false;
    const likes = videoActual.usuariosLikes || [];
    return likes.includes(usuario.carne);
}

function renderDetalle() {
    if (!videoActual) return;

    const videoActualEl = document.querySelector("#detalleVideo video");
    const tiempoGuardado = videoActualEl ? videoActualEl.currentTime : 0;
    const reproduciendo = videoActualEl ? !videoActualEl.paused : false;

    const conectado = estaSesionActiva();
    const totalComentarios = (videoActual.comentarios || [])
        .reduce((acc, c) => acc + 1 + (c.respuestas ? c.respuestas.length : 0), 0);

    document.getElementById("detalleVideo").innerHTML = `
        <video class="reproductor" controls
               src="${escapeHtml(videoActual.urlVideo)}"
               poster="${escapeHtml(videoActual.poster)}"></video>

        <div class="detalle-cabecera">
            <div>
                <h2 class="detalle-titulo">${escapeHtml(videoActual.titulo)}</h2>
                <div class="detalle-meta">
                    <span class="detalle-badge">${escapeHtml(videoActual.categoria)}</span>
                    <span>⏱ ${escapeHtml(videoActual.duracion)}</span>
                    <span>❤️ ${videoActual.likes ?? 0} likes</span>
                    <span>💬 ${totalComentarios} comentarios</span>
                </div>
            </div>
        </div>

        <p class="detalle-descripcion">${escapeHtml(videoActual.descripcion)}</p>

        <div class="detalle-acciones">
            <button class="boton-like ${usuarioDioLike() ? "activo" : ""}"
                    id="botonLike"
                    ${conectado ? "" : "disabled"} title="${conectado ? "" : "Inicia sesión para dar like"}"
                    onclick="darLike()">
                ${usuarioDioLike() ? "❤️" : "🤍"} <span id="contadorLikes">${videoActual.likes ?? 0}</span>
            </button>
            <button class="boton-like" onclick="irAComentarios()">💬 Comentarios</button>
        </div>

        ${conectado
            ? ""
            : `<div class="aviso-sesion">
                   <span>🔒</span>
                   <span>Inicia sesión para dar Me gusta, comentar y responder.</span>
                   <button class="btn btn-acento" onclick="cambiarTabAuth('login'); abrirAuth()">Iniciar sesión</button>
               </div>`}

        <section class="comentarios" id="seccionComentarios">
            <h3 class="comentarios-titulo">Comentarios (${totalComentarios})</h3>
            ${conectado
                ? `<div class="comentario-form">
                       <input id="nuevoComentario" type="text" placeholder="Escribe un comentario..."
                              onkeydown="if(event.key==='Enter') publicarComentario()">
                       <button onclick="publicarComentario()">Comentar</button>
                   </div>`
                : ""}
            <div id="listaComentarios">
                ${renderComentarios(videoActual.comentarios || [], conectado)}
            </div>
        </section>
    `;

    const nuevoVideo = document.querySelector("#detalleVideo video");
    if (nuevoVideo && tiempoGuardado > 0) {
        nuevoVideo.currentTime = tiempoGuardado;
        if (reproduciendo) nuevoVideo.play().catch(() => {});
    }
}

function renderComentarios(comentarios, conectado) {
    if (!comentarios || comentarios.length === 0) {
        return `<div class="sin-comentarios">Aún no hay comentarios. ¡Sé el primero en comentar!</div>`;
    }

    return comentarios.map(comentario => {
        const esPropio = conectado && comentario.carne === usuario.carne;
        const respuestas = comentario.respuestas || [];

        const respuestasHtml = respuestas.map(respuesta => {
            const esPropia = conectado && respuesta.carne === usuario.carne;
            return `
                <div class="respuesta">
                    <div class="comentario-autor">
                        <span class="comentario-avatar">${escapeHtml((respuesta.estudiante || "?").trim().charAt(0).toUpperCase())}</span>
                        <span>
                            <span class="comentario-nombre">${escapeHtml(respuesta.estudiante)}</span><br>
                            <span class="comentario-fecha">${escapeHtml(respuesta.fecha)}</span>
                        </span>
                    </div>
                    <p class="comentario-texto">${escapeHtml(respuesta.texto)}</p>
                    ${esPropia
                        ? `<div class="comentario-acciones">
                               <button class="btn-eliminar" onclick="eliminarComentario(${respuesta.id}, event)">Eliminar</button>
                           </div>`
                        : ""}
                </div>`;
        }).join("");

        return `
            <div class="comentario">
                <div class="comentario-principal">
                    <div class="comentario-autor">
                        <span class="comentario-avatar">${escapeHtml((comentario.estudiante || "?").trim().charAt(0).toUpperCase())}</span>
                        <span>
                            <span class="comentario-nombre">${escapeHtml(comentario.estudiante)}</span><br>
                            <span class="comentario-fecha">${escapeHtml(comentario.fecha)}</span>
                        </span>
                    </div>
                    <p class="comentario-texto">${escapeHtml(comentario.texto)}</p>
                    <div class="comentario-acciones">
                        ${conectado
                            ? `<button onclick="abrirFormRespuesta(${comentario.id})">Responder</button>`
                            : ""}
                        ${esPropio
                            ? `<button class="btn-eliminar" onclick="eliminarComentario(${comentario.id}, event)">Eliminar</button>`
                            : ""}
                    </div>
                </div>

                ${respuestas.length > 0 ? `<div class="respuestas">${respuestasHtml}</div>` : ""}
                <div id="zonaRespuesta_${comentario.id}"></div>
            </div>`;
    }).join("");
}

function irAComentarios() {
    const seccion = document.getElementById("seccionComentarios");
    if (seccion) seccion.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- Like (toggle) ---------- */

async function darLike() {
    if (!requiereSesion()) return;
    if (!videoActual) return;

    const boton = document.getElementById("botonLike");
    if (boton) boton.disabled = true;

    try {
        const respuesta = await apiEnviar(`/api/interaccionvideo/${videoActual.id}/like`, {
            carne: usuario.carne
        });

        videoActual.likes = respuesta.likesTotales;
        const index = videos.findIndex(v => v.id === videoActual.id);
        if (index !== -1) videos[index].likes = respuesta.likesTotales;

        renderDetalle();
        renderGrilla();
        mostrarToast(respuesta.dioLike ? "¡Like agregado!" : "Like eliminado");
    } catch (error) {
        mostrarToast(error.message, true);
    } finally {
        if (boton) boton.disabled = false;
    }
}

/* ---------- Comentarios ---------- */

async function publicarComentario() {
    if (!requiereSesion() || !videoActual) return;

    const input = document.getElementById("nuevoComentario");
    const texto = input.value.trim();

    if (!texto) {
        mostrarToast("Escribe un comentario antes de publicar.", true);
        return;
    }

    try {
        await apiEnviar(`/api/interaccionvideo/${videoActual.id}/comentario`, {
            carne: usuario.carne,
            texto
        });
        mostrarToast("Comentario publicado");
        await cargarDetalleVideo(videoActual.id);
        renderGrilla();
    } catch (error) {
        mostrarToast(error.message, true);
    }
}

function abrirFormRespuesta(comentarioId) {
    const zona = document.getElementById(`zonaRespuesta_${comentarioId}`);
    if (!zona) return;

    zona.innerHTML = `
        <div class="form-respuesta">
            <input id="respuesta_${comentarioId}" type="text"
                   placeholder="Escribe una respuesta..."
                   onkeydown="if(event.key==='Enter') responderComentario(${comentarioId})">
            <button onclick="responderComentario(${comentarioId})">Responder</button>
        </div>`;
    document.getElementById(`respuesta_${comentarioId}`).focus();
}

async function responderComentario(comentarioId) {
    if (!requiereSesion() || !videoActual) return;

    const input = document.getElementById(`respuesta_${comentarioId}`);
    const texto = input.value.trim();

    if (!texto) {
        mostrarToast("Escribe una respuesta.", true);
        return;
    }

    try {
        await apiEnviar(`/api/interaccionvideo/comentario/${comentarioId}/responder`, {
            carne: usuario.carne,
            texto
        });
        mostrarToast("Respuesta publicada");
        await cargarDetalleVideo(videoActual.id);
        renderGrilla();
    } catch (error) {
        mostrarToast(error.message, true);
    }
}

async function eliminarComentario(comentarioId, evento) {
    if (evento) {
        evento.stopPropagation();
    }
    if (!requiereSesion() || !videoActual) return;

    if (!confirm("¿Deseas eliminar este comentario?")) return;

    try {
        await apiEliminar(`/api/interaccionvideo/comentario/${comentarioId}?carne=${encodeURIComponent(usuario.carne)}`);
        mostrarToast("Comentario eliminado");
        await cargarDetalleVideo(videoActual.id);
        renderGrilla();
    } catch (error) {
        mostrarToast(error.message, true);
    }
}

/* =========================================================
   Inicialización
   ========================================================= */

window.onload = async function () {
    restaurarSesion();
    actualizarZonaUsuario();
    renderFiltros();
    await cargarVideos();
    await cargarCategorias();
};
