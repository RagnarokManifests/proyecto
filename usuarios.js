(function () {
  'use strict';

  let usuarioActivo = null;
  let esControl = false;
  let misSolicitudes = [];
  let usuarios = [];
  let solicitudNotificadaId = null;

  const ROLES = ['Estudiante', 'Docente', 'Control de Estudio'];
  const ANIOS = ['1er', '2do', '3er', '4to', '5to', '6to'];

  const DEFINICION_CAMPOS = {
    nombreEstudiante: { label: 'Nombre completo del estudiante', tipo: 'text', placeholder: 'Ej. María Fernanda Pérez', full: true },
    cedulaEstudiante: { label: 'Cédula de identidad o escolar', tipo: 'text', placeholder: 'Ej. V-32.456.789' },
    anio: { label: 'Año', tipo: 'select', opciones: ANIOS },
    seccion: { label: 'Sección', tipo: 'text', placeholder: 'Ej. A, B, U...', defecto: 'A' },
    nivel: { label: 'Nivel / Modalidad de educación', tipo: 'text', placeholder: 'Ej. Primaria, Media General...', defecto: 'Primaria' },
    anioEscolar: { label: 'Año escolar', tipo: 'text', placeholder: 'Ej. 2025-2026', defecto: '2025-2026' },
    representanteNombre: { label: 'Nombre completo del representante', tipo: 'text', placeholder: 'Ej. Carlos Pérez', full: true },
    representanteCedula: { label: 'Cédula del representante', tipo: 'text', placeholder: 'Ej. V-12.345.678' },
    fechaAsistencia: { label: 'Fecha de asistencia', tipo: 'text', placeholder: 'Ej. 24 de Abril de 2026' },
    horas: { label: 'Horas de labor social cumplidas', tipo: 'text', placeholder: 'Ej. 60' },
    fechaInicio: { label: 'Fecha de inicio', tipo: 'text', placeholder: 'Ej. 10/01/2026' },
    fechaFin: { label: 'Fecha de fin', tipo: 'text', placeholder: 'Ej. 20/03/2026' },
    motivoRetiro: { label: 'Motivo de retiro', tipo: 'text', placeholder: 'Ej. Cambio de residencia', full: true },
  };

  const CAMPOS_POR_TIPO = {
    estudio: ['nombreEstudiante', 'cedulaEstudiante', 'anio', 'seccion', 'nivel', 'anioEscolar'],
    inscripcion: ['nombreEstudiante', 'cedulaEstudiante', 'anio', 'seccion', 'nivel', 'anioEscolar'],
    aceptacion: ['nombreEstudiante', 'cedulaEstudiante', 'anio', 'nivel', 'anioEscolar'],
    asistencia: ['nombreEstudiante', 'cedulaEstudiante', 'anio', 'seccion', 'representanteNombre', 'representanteCedula', 'fechaAsistencia'],
    labor_social: ['nombreEstudiante', 'cedulaEstudiante', 'seccion', 'anioEscolar', 'horas', 'fechaInicio', 'fechaFin'],
    retiro: ['nombreEstudiante', 'cedulaEstudiante', 'anio', 'nivel', 'anioEscolar', 'motivoRetiro'],
  };

  function valorPorDefecto(clave) {
    if (clave === 'nombreEstudiante' && usuarioActivo) return usuarioActivo.fullName || '';
    if (clave === 'cedulaEstudiante' && usuarioActivo) return usuarioActivo.cedula || '';
    return DEFINICION_CAMPOS[clave]?.defecto || '';
  }

  function renderCamposSolicitud() {
    const tipo = document.getElementById('requestType').value;
    const contenedor = document.getElementById('requestFields');
    const campos = CAMPOS_POR_TIPO[tipo] || CAMPOS_POR_TIPO.estudio;

    const previos = {};
    contenedor.querySelectorAll('[data-campo]').forEach((el) => {
      previos[el.dataset.campo] = el.value;
    });

    const htmlCampos = campos.map((clave) => {
      const def = DEFINICION_CAMPOS[clave];
      const valor = previos[clave] !== undefined && previos[clave] !== '' ? previos[clave] : valorPorDefecto(clave);
      const id = `reqField_${clave}`;
      const claseFull = def.full ? ' full' : '';
      if (def.tipo === 'select') {
        const opciones = def.opciones.map((op) =>
          `<option value="${op}" ${valor === op ? 'selected' : ''}>${op} Año</option>`
        ).join('');
        return `<div class="form-group${claseFull}"><label for="${id}">${escaparHTML(def.label)}</label><select id="${id}" data-campo="${clave}">${opciones}</select></div>`;
      }
      return `<div class="form-group${claseFull}"><label for="${id}">${escaparHTML(def.label)}</label><input type="text" id="${id}" data-campo="${clave}" placeholder="${escaparHTML(def.placeholder || '')}" value="${escaparHTML(valor)}"></div>`;
    }).join('');

    contenedor.innerHTML = `
      <div class="dynamic-fields-title">Datos necesarios para esta constancia</div>
      <div class="dynamic-fields-grid">${htmlCampos}</div>
    `;
  }

  function recopilarDatosSolicitud() {
    const tipo = document.getElementById('requestType').value;
    const campos = CAMPOS_POR_TIPO[tipo] || CAMPOS_POR_TIPO.estudio;
    const datos = {};
    for (const clave of campos) {
      const el = document.querySelector(`#requestFields [data-campo="${clave}"]`);
      const valor = el ? el.value.trim() : '';
      if (!valor) {
        return { error: `Completa el campo "${DEFINICION_CAMPOS[clave].label}".`, campo: el };
      }
      datos[clave] = valor;
    }
    return { datos };
  }

  async function api(ruta, opciones = {}) {
    let respuesta;
    try {
      respuesta = await fetch(ruta, {
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        ...opciones,
      });
    } catch (error) {
      throw new Error('No se pudo conectar con el servidor. Abre el sistema desde http://127.0.0.1:5000.');
    }
    let datos = {};
    try {
      datos = await respuesta.json();
    } catch (error) {
      datos = {};
    }
    if (!respuesta.ok) {
      throw new Error(datos.error || 'Ocurrió un error inesperado.');
    }
    return datos;
  }

  function esControlUser(user) {
    return !!user && (user.role === 'Control de Estudio' || user.username === 'admin');
  }

  function escaparHTML(texto) {
    const div = document.createElement('div');
    div.innerText = texto == null ? '' : String(texto);
    return div.innerHTML;
  }

  function formatearFecha(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso || '';
    return d.toLocaleDateString('es-VE') + ' ' +
      d.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
  }

  function mostrarAviso(elemento, texto, tipo) {
    elemento.innerText = texto;
    elemento.style.display = 'block';
    elemento.style.background = tipo === 'ok' ? '#d4edda' : '#f8d7da';
    elemento.style.color = tipo === 'ok' ? '#155724' : '#721c24';
  }

  function textoEstado(estado) {
    if (estado === 'aprobada') return 'Aprobada';
    if (estado === 'rechazada') return 'Rechazada';
    return 'Pendiente';
  }

  async function cargarMisSolicitudes() {
    try {
      misSolicitudes = await api('/api/mis-solicitudes');
      renderMisSolicitudes();
      mostrarAvisoConstanciaLista();
    } catch (error) {
      console.error(error);
    }
  }

  function mostrarAvisoConstanciaLista() {
    const listaParaNotificar = misSolicitudes.find(
      (s) => s.estado === 'aprobada' && s.constancia && !s.leido
    );
    const banner = document.getElementById('readyBanner');
    if (!listaParaNotificar) {
      banner.classList.remove('open');
      solicitudNotificadaId = null;
      return;
    }
    solicitudNotificadaId = listaParaNotificar.id;
    document.getElementById('readyBannerTitle').innerText =
      `¡Tu ${listaParaNotificar.tipoNombre} está lista!`;
    document.getElementById('readyBannerMsg').innerText =
      listaParaNotificar.mensaje || 'Control de Estudio ya generó tu constancia. Puedes verla o descargarla ahora.';
    banner.classList.add('open');
  }

  async function marcarSolicitudLeida(id) {
    if (!id) return;
    try {
      await api(`/api/mis-solicitudes/${id}/leido`, { method: 'POST' });
      const item = misSolicitudes.find((s) => String(s.id) === String(id));
      if (item) item.leido = true;
      mostrarAvisoConstanciaLista();
    } catch (error) {
      console.error(error);
    }
  }

  function renderMisSolicitudes() {
    const contenedor = document.getElementById('myRequests');
    if (!misSolicitudes.length) {
      contenedor.innerHTML = '<div class="empty">Todavía no has solicitado ninguna constancia.</div>';
      return;
    }
    contenedor.innerHTML = misSolicitudes.map((s) => {
      const aprobada = s.estado === 'aprobada' && s.constancia;
      return `<div class="request-item ${s.estado}">
        <div class="request-item-top">
          <strong>${escaparHTML(s.tipoNombre)}</strong>
          <span class="badge ${s.estado}">${textoEstado(s.estado)}</span>
        </div>
        <div class="meta">Solicitada: ${formatearFecha(s.creado)}</div>
        ${s.atendidoPor ? `<div class="meta">Atendida por: ${escaparHTML(s.atendidoPor)}</div>` : ''}
        ${aprobada && s.mensaje ? `<div class="meta" style="color:#155724;font-weight:600;margin-top:4px;">${escaparHTML(s.mensaje)}</div>` : ''}
        ${s.estado === 'rechazada' && s.mensaje ? `<div class="meta">Motivo: ${escaparHTML(s.mensaje)}</div>` : ''}
        ${aprobada ? `<button type="button" class="primary-btn small" data-ver="${s.id}">Ver constancia</button>` : ''}
      </div>`;
    }).join('');
  }

  function verConstancia(id) {
    const solicitud = misSolicitudes.find((s) => String(s.id) === String(id));
    if (!solicitud || !solicitud.constancia) {
      alert('Esa constancia todavía no está disponible.');
      return;
    }
    document.getElementById('constanciaInfo').innerHTML =
      `<strong>${escaparHTML(solicitud.tipoNombre)}</strong><br>Solicitada el ${formatearFecha(solicitud.creado)}`;
    document.getElementById('constanciaSheet').innerHTML = `
      <div class="doc-header-text">
        República Bolivariana de Venezuela<br>
        Ministerio del Poder Popular para la Educación<br>
        Unidad Educativa Nacional "Pedro Felipe Ledezma"<br>
        Código de Dependencia: OD16670104<br>
        Circuito La Yaguara - Parroquia Antímano
      </div>
      <h2 class="doc-title">${escaparHTML(solicitud.constancia.titulo || solicitud.tipoNombre)}</h2>
      <div class="doc-body">${solicitud.constancia.html || ''}</div>
      <div class="doc-signature">
        <br><br>
        <strong>Profesora Glenda Josefina Hurtado</strong><br>
        C.I. N° V-6.220.989<br>
        Directora
      </div>`;
    document.getElementById('constanciaModal').classList.add('open');
  }

  function cerrarConstancia() {
    document.getElementById('constanciaModal').classList.remove('open');
  }

  document.getElementById('myRequests').addEventListener('click', (e) => {
    const boton = e.target.closest('button[data-ver]');
    if (boton) {
      marcarSolicitudLeida(boton.dataset.ver);
      verConstancia(boton.dataset.ver);
    }
  });
  document.getElementById('readyBannerViewBtn').addEventListener('click', () => {
    if (!solicitudNotificadaId) return;
    const id = solicitudNotificadaId;
    marcarSolicitudLeida(id);
    verConstancia(id);
  });
  document.getElementById('readyBannerCloseBtn').addEventListener('click', () => {
    marcarSolicitudLeida(solicitudNotificadaId);
  });
  document.getElementById('printConstanciaModalBtn').addEventListener('click', () => {
    window.print();
  });
  document.getElementById('requestType').addEventListener('change', renderCamposSolicitud);
  document.getElementById('closeConstanciaModal').addEventListener('click', cerrarConstancia);
  document.getElementById('constanciaModal').addEventListener('click', (e) => {
    if (e.target === document.getElementById('constanciaModal')) cerrarConstancia();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cerrarConstancia();
  });

  document.getElementById('requestBtn').addEventListener('click', async () => {
    const identificador = document.getElementById('requestIdentifier').value.trim();
    const tipo = document.getElementById('requestType').value;
    const aviso = document.getElementById('requestNotice');

    if (!identificador) {
      mostrarAviso(aviso, 'Escribe tu usuario, nombre completo o cédula.', 'error');
      return;
    }

    const validacion = recopilarDatosSolicitud();
    if (validacion.error) {
      mostrarAviso(aviso, validacion.error, 'error');
      if (validacion.campo) validacion.campo.focus();
      return;
    }

    try {
      const resultado = await api('/api/solicitudes', {
        method: 'POST',
        body: JSON.stringify({ identificador: identificador, tipo: tipo, datos: validacion.datos }),
      });
      mostrarAviso(aviso, resultado.mensaje || 'Datos enviados a Control de Estudio.', 'ok');
      await cargarMisSolicitudes();
    } catch (error) {
      mostrarAviso(aviso, error.message, 'error');
    }
  });

  async function cargarUsuarios() {
    try {
      usuarios = await api('/api/usuarios');
      renderUsuarios();
    } catch (error) {
      mostrarAviso(document.getElementById('adminNotice'), error.message, 'error');
    }
  }

  function renderUsuarios() {
    const cuerpo = document.getElementById('usersBody');
    if (!usuarios.length) {
      cuerpo.innerHTML = '<tr><td colspan="6" class="empty">No hay usuarios registrados.</td></tr>';
      return;
    }
    cuerpo.innerHTML = usuarios.map((u) => {
      const esAdmin = u.username === 'admin';
      const opciones = ROLES.map((rol) =>
        `<option value="${rol}" ${u.role === rol ? 'selected' : ''}>${rol}</option>`
      ).join('');
      return `<tr>
        <td><strong>${escaparHTML(u.fullName)}</strong><br><small>@${escaparHTML(u.username)}</small></td>
        <td>${escaparHTML(u.email || '—')}</td>
        <td>${escaparHTML(u.phone || '—')}</td>
        <td>${escaparHTML(u.cedula || '—')}</td>
        <td><select data-role-for="${u.id}" ${esAdmin ? 'disabled' : ''}>${opciones}</select></td>
        <td><button type="button" class="ghost-btn" data-save-role="${u.id}" ${esAdmin ? 'disabled' : ''}>Guardar rol</button></td>
      </tr>`;
    }).join('');
  }

  document.getElementById('createUserBtn').addEventListener('click', async () => {
    const aviso = document.getElementById('adminNotice');
    const datos = {
      fullName: document.getElementById('newFullName').value.trim(),
      username: document.getElementById('newUsername').value.trim().toLowerCase(),
      email: document.getElementById('newEmail').value.trim(),
      phone: document.getElementById('newPhone').value.trim(),
      cedula: document.getElementById('newCedula').value.trim(),
      password: document.getElementById('newPassword').value,
      role: document.getElementById('newRole').value,
    };
    if (!datos.fullName || !datos.username || !datos.email || !datos.password) {
      mostrarAviso(aviso, 'Faltan datos por llenar (nombre, usuario, correo y contraseña).', 'error');
      return;
    }
    try {
      await api('/api/usuarios', {
        method: 'POST',
        body: JSON.stringify(datos),
      });
      ['newFullName', 'newUsername', 'newEmail', 'newPhone', 'newCedula', 'newPassword']
        .forEach((id) => { document.getElementById(id).value = ''; });
      mostrarAviso(aviso, 'Usuario creado correctamente.', 'ok');
      await cargarUsuarios();
    } catch (error) {
      mostrarAviso(aviso, error.message, 'error');
    }
  });

  document.getElementById('usersBody').addEventListener('click', async (e) => {
    const boton = e.target.closest('button[data-save-role]');
    if (!boton) return;
    const id = boton.dataset.saveRole;
    const selector = document.querySelector(`select[data-role-for="${id}"]`);
    if (!selector) return;
    try {
      await api(`/api/usuarios/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ role: selector.value }),
      });
      mostrarAviso(document.getElementById('adminNotice'), 'Rol actualizado correctamente.', 'ok');
      await cargarUsuarios();
    } catch (error) {
      mostrarAviso(document.getElementById('adminNotice'), error.message, 'error');
    }
  });

  document.getElementById('refreshMyBtn').addEventListener('click', cargarMisSolicitudes);
  document.getElementById('refreshUsersBtn').addEventListener('click', cargarUsuarios);

  async function iniciar() {
    try {
      const { user } = await api('/api/sesion');
      if (!user) {
        alert('Acceso denegado. Por favor, inicia sesión primero.');
        window.location.href = 'index.html';
        return;
      }
      usuarioActivo = user;
      esControl = esControlUser(user);

      document.getElementById('userName').innerText = user.fullName;
      document.getElementById('userRole').innerText = user.role;
      document.getElementById('requestIdentifier').value = user.username;
      document.getElementById('linkConstancias').style.display = esControl ? 'inline-block' : 'none';
      document.getElementById('adminPanel').style.display = esControl ? 'block' : 'none';
      renderCamposSolicitud();

      await cargarMisSolicitudes();
      if (esControl) await cargarUsuarios();
      setInterval(cargarMisSolicitudes, 10000);
    } catch (error) {
      alert(error.message);
      window.location.href = 'index.html';
    }
  }

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try {
      await api('/api/logout', { method: 'POST' });
    } catch (error) {
      // La redirección se hace igualmente.
    }
    localStorage.removeItem('activeUser');
    window.location.href = 'index.html';
  });

  iniciar();

  // FIN_USUARIOS_1

})();
