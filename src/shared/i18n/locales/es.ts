import type { TranslationCatalog } from "../types.js";

export const es = {
  "admin.nativePilot.makeOptional": "Hacer Zoom opcional",
  "server.quiz.nativeSelectionInvalid": "Selección de aplicación inválida.",
  "server.quiz.nativeSelectionLocked": "La política institucional de aplicaciones no es opcional.",
  "server.quiz.nativeSelectionUnavailable": "No se pudo verificar el contexto institucional del curso.",
  "instructor.nativeSelection.separateSave":
    "Guarda la selección de aplicaciones por separado. Guardar o restablecer los demás ajustes no modifica esta selección.",
  "instructor.nativeSelection.title": "Aplicaciones autorizadas",
  "instructor.nativeSelection.course": "Configuración del curso",
  "instructor.nativeSelection.inherit": "Heredar configuración",
  "instructor.nativeSelection.selected": "Permitir Zoom",
  "instructor.nativeSelection.excluded": "Excluir Zoom",
  "instructor.nativeSelection.enabled": "Política efectiva: Zoom permitido",
  "instructor.nativeSelection.disabled": "Política efectiva: Zoom no permitido",
  "instructor.nativeSelection.save": "Guardar selección de aplicaciones",
  "instructor.nativeSelection.error": "No se pudo consultar o guardar la política de aplicaciones.",
  "instructor.nativeSelection.saved": "Selección de aplicaciones guardada.",
  "server.admin.nativePilotConfirmRequired": "Confirma que no hay evaluaciones piloto en curso ni próximas a iniciar.",
  "server.seb.nativePilotUnavailable":
    "No se pudo verificar la política institucional de aplicaciones. Vuelve a abrir la evaluación o contacta al administrador.",
  "server.admin.nativePilotPolicyInvalid": "Selecciona una política de Zoom válida.",
  "server.admin.nativePilotInitializeFirst": "Inicializa primero el catálogo institucional.",
  "server.admin.nativePilotPermissionDenied": "No se pudo verificar la cuenta de Canvas o el permiso administrativo.",
  "admin.nativePilot.title": "Aplicaciones nativas — piloto",
  "admin.nativePilot.description":
    "Administra el perfil homologado de Zoom para los cursos piloto seleccionados. Los demás cursos conservan la configuración anterior.",
  "admin.nativePilot.required": "Obligatoria",
  "admin.nativePilot.blocked": "Bloqueada",
  "admin.nativePilot.optional": "Opcional",
  "admin.nativePilot.uninitialized": "Catálogo sin inicializar",
  "admin.nativePilot.courses": "Cursos piloto vinculados",
  "admin.nativePilot.allCourses":
    "Todos los cursos habilitados; se mantiene el requisito de vinculación administrativa.",
  "admin.nativePilot.inactive": "No hay cursos piloto vinculados configurados.",
  "admin.nativePilot.confirm": "Confirmo que no hay evaluaciones piloto en curso ni próximas a iniciar.",
  "admin.nativePilot.initialize": "Inicializar perfil de Zoom",
  "admin.nativePilot.enable": "Hacer Zoom obligatorio",
  "admin.nativePilot.disable": "Bloquear Zoom",
  "admin.nativePilot.error": "No se pudo consultar o actualizar el catálogo de aplicaciones.",
  "server.admin.selectTerm": "Selecciona un periodo académico activo de Canvas.",
  "server.admin.outsideRoot": "El curso no pertenece a esta cuenta raíz de Canvas.",
  "server.admin.presetLimit": "Esta cuenta ya alcanzó el límite de 32 herramientas institucionales preconfiguradas.",
  "server.admin.presetAssigned": "Retira esta herramienta de los cursos asignados antes de eliminarla.",
  "server.admin.assignedBoolean": "El campo assigned debe ser un valor booleano.",
  "server.admin.rolloutFailed": "No se pudo actualizar el curso. La asignación se guardó y puede volver a intentarse.",
  "server.admin.rolloutLimit": "Una distribución puede incluir como máximo 2.000 cursos conectados.",
  "server.admin.resetConfirm": "Ingresa el identificador del curso de Canvas para confirmar el restablecimiento.",
  "server.admin.resetDone":
    "Se eliminaron los códigos de acceso de las evaluaciones en Canvas y se restableció la configuración local del curso. Se conservó la autorización de Canvas.",
  "server.admin.resetBusy":
    "El restablecimiento de este curso ya está en progreso. Espera a que finalice antes de volver a intentarlo.",
  "server.admin.resetIdentity":
    "Canvas no proporcionó un identificador de evaluación necesario para el restablecimiento. No se eliminaron los registros del curso; actualiza el curso y vuelve a intentarlo.",
  "server.admin.resetRollback":
    "El restablecimiento se detuvo, pero no se pudieron restaurar uno o más códigos de acceso anteriores de Canvas. Actualiza el curso y verifica cada evaluación antes de volver a intentarlo.",
  "server.admin.resetUnknown":
    "No se pudo confirmar el resultado del restablecimiento en la base de datos y es posible que haya finalizado. Actualiza el estado local del curso y verifica los códigos de acceso de todas las evaluaciones de Canvas antes de volver a intentarlo.",
  "server.admin.resetMissingCode":
    "Una evaluación habilitada y guardada no tiene un código de acceso de Canvas recuperable. No se eliminaron los registros del curso; verifica la evaluación y regulariza su código de acceso antes de volver a intentarlo.",
  "server.admin.resetLockLost":
    "No se pudo confirmar que el restablecimiento mantuviera el bloqueo de operación hasta finalizar. Es posible que haya finalizado; actualiza el curso y verifica los códigos de acceso de las evaluaciones de Canvas antes de volver a intentarlo.",
  "server.admin.resetAssessmentBusy":
    "Ya hay una actualización de evaluación en progreso. Espera a que finalice, actualiza el curso y vuelve a intentarlo; no se eliminaron los registros del curso.",
  "server.admin.resetAuthExpired":
    "La autorización de Canvas expiró antes de poder deshabilitar todas las evaluaciones. Vuelve a conectar Canvas e inténtalo nuevamente; no se eliminaron los registros del curso.",
  "server.admin.resetPermissionDenied":
    "Canvas denegó el acceso a al menos una evaluación. Revisa los permisos de la Developer Key del administrador y del curso, e inténtalo nuevamente; no se eliminaron los registros del curso.",
  "server.admin.resetCanvasFailed":
    "Canvas no pudo deshabilitar todas las evaluaciones. No se eliminaron los registros del curso; espera un momento, actualiza el curso y vuelve a intentar el restablecimiento.",
  "server.admin.settingMissing": "No se encontró una configuración de Safe Online Exam para esta evaluación.",
  "server.admin.notEnabled": "Safe Online Exam no está habilitado para esta evaluación.",
  "server.admin.requiredBoolean": "El campo required debe ser un valor booleano.",
  "server.admin.assessmentMissing": "No se encontró la evaluación.",
  "server.admin.presetMissing": "No se encontró la herramienta institucional preconfigurada.",
  "server.admin.courseMissing": "No se encontró el curso conectado.",
  "server.admin.courseIdsRequired": "Proporciona uno o más identificadores o URL de cursos de Canvas.",
  "server.admin.courseIdsRange": "Proporciona entre 1 y {limit} identificadores o URL válidos de cursos de Canvas.",
  "server.admin.bulkSelectionRequired": "Debes realizar una selección para la asignación masiva.",
  "server.admin.bulkBooleans": "Los campos assigned y all deben ser valores booleanos.",
  "server.admin.connectedCourseRequired": "Selecciona al menos un curso conectado.",
  "server.admin.untitledAssessment": "Evaluación sin título",
  "server.admin.presetRequired": "Debes proporcionar una herramienta institucional preconfigurada.",
  "server.admin.presetLength":
    "Los nombres de las herramientas deben tener entre 1 y 80 caracteres y las descripciones como máximo 240 caracteres.",
  "server.admin.presetDefinition": "Debes proporcionar una definición válida de la herramienta externa.",
  "server.admin.presetResources":
    "Los recursos de la herramienta deben utilizar URL HTTPS explícitas o dominios confirmados.",
  "server.admin.presetLaunchUrl":
    "Las herramientas requieren una URL HTTPS de inicio exacta y reglas de acceso a recursos seguras.",
  "server.admin.classicIdMissing": "El identificador de la evaluación clásica no está disponible.",
  "server.admin.newQuizIdMissing": "El identificador de la tarea de New Quizzes no está disponible.",
  "server.home.launchTitle": "Iniciar desde Canvas",
  "server.home.launchHelp":
    "Esta herramienta está disponible a través de Canvas. Abre el curso en Canvas e inicia Safe Online Exam desde el enlace LTI configurado.",

  "common.save": "Guardar",
  "common.cancel": "Cancelar",
  "common.close": "Cerrar",
  "common.confirm": "Confirmar",
  "common.loading": "Cargando...",
  "common.search": "Buscar",
  "common.connect": "Conectar",
  "common.enable": "Habilitar",
  "common.disable": "Deshabilitar",
  "common.retry": "Reintentar",
  "common.error": "Ha ocurrido un error.",
  "common.appLoading": "Cargando Safe Online Exam",

  "admin.title": "Administración de evaluaciones seguras",
  "admin.courses": "Cursos",
  "admin.configuredCourses": "Cursos configurados",
  "admin.institutionSettings": "Configuración institucional",
  "admin.manageCourses": "Gestionar cursos y evaluaciones",
  "admin.manageApprovedTools": "Gestionar herramientas autorizadas",
  "admin.operationalTerm": "Período académico operativo",
  "admin.showPastCourses": "Mostrar cursos anteriores y otros cursos",
  "admin.searchCourses": "Buscar por nombre, código o docente...",
  "admin.coursePasswords": "Contraseñas del curso",
  "admin.refreshCourse": "Sincronizar curso",
  "admin.resetCourse": "Restablecer curso",

  "seb.startExam": "Iniciar evaluación segura",
  "seb.resumeExam": "Continuar evaluación segura",
  "seb.startPassword": "Contraseña de inicio",
  "seb.exitPassword": "Contraseña de salida",
  "seb.accessCode": "Código de acceso",
  "seb.downloadConfiguration": "Descargar configuración",
  "seb.setupCheck": "Comprobación del equipo",

  "admin.accessCodeRotated": "Se renovó el código de acceso de Canvas.",
  "admin.active": "Safe Online Exam activo",
  "admin.approvedTools": "Herramientas de evaluación autorizadas",
  "admin.approvedToolsCourse": "Herramientas autorizadas para este curso",
  "admin.approvedToolsHelp":
    "Define una sola vez las URL de lanzamiento de confianza y las reglas de recursos; luego asigna cada herramienta a los cursos que la necesiten.",
  "admin.assessmentCountTitle": "{enabled} de {total} evaluaciones requieren Safe Online Exam",
  "admin.assessmentDisabled": "Se deshabilitó Safe Online Exam para esta evaluación.",
  "admin.assessmentEnabled": "Se habilitó Safe Online Exam para esta evaluación.",
  "admin.assessmentExitReset":
    "Se restableció la contraseña de salida de la evaluación al valor predeterminado del curso.",
  "admin.assessmentReset": "Se restableció la evaluación con la configuración predeterminada del curso.",
  "admin.assessmentSummary": "{enabled} configuradas · {total} en total",
  "admin.assessments": "Evaluaciones",
  "admin.assignCourses": "Asignar cursos",
  "admin.assigned": "Asignada",
  "admin.assignedCourseMany": "Asignada a {count} cursos",
  "admin.assignedCourseOne": "Asignada a {count} curso",
  "admin.assignedToolsDescription":
    "Las herramientas asignadas están disponibles para los docentes en todo el curso y en cuestionarios individuales.",
  "admin.availableTool": "Disponible",
  "admin.browserNotRequired": "Navegador seguro no requerido",
  "admin.canvasAccessCode": "Código de acceso de Canvas",
  "admin.canvasAccount": "Cuenta de Canvas {id}",
  "admin.canvasStatusReview": "Revisar estado en Canvas",
  "admin.canvasStatusUnavailable": "Estado en Canvas no disponible",
  "admin.classicQuiz": "Cuestionario clásico",
  "admin.closeCourseReset": "Cerrar restablecimiento del curso",
  "admin.confirm.deletePresetMany": "¿Eliminar «{name}»? Se quitará de {count} cursos asignados.",
  "admin.confirm.deletePresetOne": "¿Eliminar «{name}»? Se quitará de {count} curso asignado.",
  "admin.confirm.resetExit":
    "¿Restablecer la contraseña de salida de esta evaluación al valor predeterminado vigente del curso o al administrado?",
  "admin.confirm.rotateCourseExit":
    "¿Renovar la contraseña de salida de este curso? Los archivos de configuración de Safe Online Exam descargados anteriormente ya no contendrán la contraseña vigente.",
  "admin.courseActive": "Activo",
  "admin.courseCompleted": "Finalizado",
  "admin.courseDeleted": "Eliminado",
  "admin.courseExitRotated": "Se renovó la contraseña de salida del curso y se mostrará durante 30 segundos.",
  "admin.courseId": "Curso {id}",
  "admin.courseRefreshed": "Se sincronizó el contenido del curso desde Canvas.",
  "admin.coursesConnected": "Se conectaron los cursos de Canvas seleccionados.",
  "admin.createFirstTool": "Crear primera herramienta de evaluación",
  "admin.enableSeb": "Habilitar Safe Online Exam",
  "admin.error.action": "No se pudo completar la acción administrativa.",
  "admin.error.confirmReset":
    "No se pudo confirmar el restablecimiento del curso. Sincroniza el curso y verifica los códigos de acceso de sus evaluaciones en Canvas antes de reintentar",
  "admin.error.deletePreset": "No se pudo eliminar la herramienta institucional.",
  "admin.error.loadCourse": "No se pudo cargar el detalle del curso.",
  "admin.error.loadDashboard": "No se pudo cargar el panel de administración.",
  "admin.error.loadMoreCourses": "No se pudieron cargar más cursos.",
  "admin.error.retryUpdates": "Algunas actualizaciones de cursos todavía requieren atención.",
  "admin.error.revealPasswords": "No se pudieron consultar las contraseñas.",
  "admin.error.rotateCourseExit": "No se pudo renovar la contraseña de salida del curso.",
  "admin.error.updateTerm": "No se pudo actualizar el período académico operativo.",
  "admin.failedAssignments": "{count} requieren reintento",
  "admin.institutionWide": "Configuración institucional",
  "admin.launchUrl": "URL de lanzamiento",
  "admin.loadMoreCourses": "Cargar más cursos",
  "admin.loadingAdministration": "Cargando administración de Safe Online Exam…",
  "admin.loadingControls": "Cargando controles administrativos",
  "admin.loadingControlsEllipsis": "Cargando controles administrativos…",
  "admin.loadingCourses": "Cargando cursos configurados…",
  "admin.loadingMore": "Cargando…",
  "admin.manageConfiguredCourses": "Gestionar cursos configurados y evaluaciones",
  "admin.newExamTool": "Nueva herramienta de evaluación",
  "admin.newQuiz": "Cuestionario nuevo",
  "admin.noActiveConfiguredCourses": "No hay cursos configurados activos en el período académico operativo.",
  "admin.noActiveTerms": "No hay períodos académicos activos en Canvas",
  "admin.noApprovedTools": "No hay herramientas de evaluación autorizadas",
  "admin.noApprovedToolsHelp":
    "Crea una herramienta para servicios como Desmos o GeoGebra y luego asígnala desde un curso.",
  "admin.noConfiguredCourses": "Todavía no hay cursos con Safe Online Exam configurado.",
  "admin.noCourseCode": "Sin código de curso",
  "admin.noDescription": "Sin descripción",
  "admin.noMatchingCourses": "No hay cursos configurados que coincidan con la búsqueda.",
  "admin.noPasswords": "No hay contraseñas configuradas en este contexto.",
  "admin.noSyncedAssessments": "No hay evaluaciones sincronizadas",
  "admin.operationalTermUpdated": "Se actualizó el período académico operativo para todos los administradores.",
  "admin.pendingAssignments": "{count} pendientes",
  "admin.presetCreated": "Se creó la herramienta institucional.",
  "admin.presetDeleted": "Se eliminó la herramienta institucional.",
  "admin.presetUpdated": "Se actualizó la herramienta institucional.",
  "admin.published": "Publicado",
  "admin.readiness.closed": "Configurado — cerrado",
  "admin.readiness.conflict": "Configurado — revisar estado en Canvas",
  "admin.readiness.incomplete": "Configurado — completar configuración",
  "admin.readiness.later": "Configurado — se abrirá más adelante",
  "admin.readiness.missing": "Configurado — no encontrado en Canvas",
  "admin.readiness.notReady": "Configurado — no está listo",
  "admin.readiness.ready": "Listo",
  "admin.readiness.refresh": "Configurado — requiere sincronización",
  "admin.readiness.unpublished": "Configurado — sin publicar",
  "admin.refreshDashboard": "Actualizar panel",
  "admin.refreshToDiscover": "Sincroniza este curso para encontrar cuestionarios clásicos y nuevos.",
  "admin.requiresSeb": "Requiere Safe Exam Browser",
  "admin.resetAdminOnly": "Restablecimiento exclusivo del administrador",
  "admin.resetCourseAction": "Deshabilitar cuestionarios y restablecer curso",
  "admin.resetCourseQuestion": "¿Restablecer {name}?",
  "admin.resetDoneMany":
    "Se deshabilitaron {count} evaluaciones de Canvas. {name} se abrirá como un nuevo curso de Safe Online Exam.",
  "admin.resetDoneOne":
    "Se deshabilitó {count} evaluación de Canvas. {name} se abrirá como un nuevo curso de Safe Online Exam.",
  "admin.resetEnterId": "Ingresa el ID del curso",
  "admin.resetExit": "Restablecer contraseña de salida",
  "admin.resetGuidedSetup": "Mostrar la configuración guiada la próxima vez que un docente abra este curso.",
  "admin.resetInProgress": "Deshabilitando cuestionarios y restableciendo…",
  "admin.resetOrder": "El restablecimiento se realiza en este orden:",
  "admin.resetPreserved":
    "Se conservan la autorización de Canvas y la conexión del administrador. Si Canvas no puede deshabilitar todas las evaluaciones, no se eliminarán los registros locales.",
  "admin.resetRemoveCodes":
    "Eliminar los códigos de acceso de Safe Online Exam de todos los cuestionarios clásicos y nuevos existentes en Canvas.",
  "admin.resetRemoveLocal":
    "Eliminar la política local del curso, la configuración de las evaluaciones, las autorizaciones de acceso al curso pendientes y las asignaciones de herramientas institucionales.",
  "admin.resetSettings": "Restablecer configuración",
  "admin.resetToConfirm": "para confirmar",
  "admin.resetWarning": "Esta acción restablece la configuración de Safe Online Exam para este curso.",
  "admin.retrySucceeded": "Se reintentaron las actualizaciones de cursos que habían fallado.",
  "admin.revealPasswords": "Consultar contraseñas",
  "admin.rolloutCompleted": "Se completó la distribución de la herramienta de evaluación.",
  "admin.rolloutFailedMany":
    "No se pudieron actualizar {count} cursos. Reintenta la distribución desde la tarjeta de la herramienta.",
  "admin.rolloutFailedOne":
    "No se pudo actualizar {count} curso. Reintenta la distribución desde la tarjeta de la herramienta.",
  "admin.rotateAccessCode": "Renovar código de acceso",
  "admin.rotateExit": "Renovar contraseña de salida",
  "admin.searchConfigured": "Buscar cursos configurados",
  "admin.searchCoursesFull": "Buscar por nombre, código, docente, período o ID",
  "admin.selectCourse": "Selecciona un curso",
  "admin.selectCourseHelp": "Selecciona un curso de Canvas para consultar su configuración de Safe Online Exam.",
  "admin.toolAssignmentCount": "{assigned} de {total} asignadas",
  "admin.toolCountMany": "{count} herramientas",
  "admin.toolCountOne": "{count} herramienta",
  "admin.toolLibrary": "Biblioteca de herramientas de evaluación",
  "admin.toolLibraryHelp":
    "Los docentes pueden usar las herramientas asignadas sin tener que introducir dominios ni reglas de URL.",
  "admin.toolNowAvailable": "{name} está disponible en este curso.",
  "admin.toolRemoved": "Se retiró {name} de este curso.",
  "admin.unpublished": "Sin publicar",
  "admin.workspace": "Área de trabajo del administrador",
  "common.delete": "Eliminar",
  "common.edit": "Editar",
  "admin.addLocation": "Agregar ubicación",
  "admin.adminScopes": "Permisos requeridos del administrador",
  "admin.adminSetupHelp":
    "Crea las claves de desarrollador API y LTI, instala mediante Client ID en la cuenta raíz, verifica las ubicaciones de navegación de cuenta y curso, registra el ID de despliegue y agrega el script detector al tema activo de Canvas.",
  "admin.adminTestStep":
    "Abre el panel de administración, completa su autorización OAuth independiente y prueba la sincronización del curso, consulta de contraseñas, restablecimiento, renovación de códigos, conexión de cursos y asignación de herramientas en un curso que no sea de producción.",
  "admin.allTerms": "Todos los períodos no finalizados",
  "admin.apiKeyStep":
    "Crea la clave de desarrollador API de Canvas con todos los permisos de la aplicación, incluidos el código de acceso del cuestionario, la consulta de la cuenta raíz, permisos, detalles del curso y token de sesión del estudiante. Luego configura la URL de retorno OAuth en",
  "admin.applying": "Aplicando…",
  "admin.approvedTemplate": "Comenzar con una plantilla autorizada",
  "admin.assignAction": "Asignar",
  "admin.assignAll": "Asignar a todos los cursos conectados",
  "admin.assignNamed": "Asignar {name}",
  "admin.assignSelected": "Asignar seleccionados ({count})",
  "admin.canvasAdmin": "Administrador de Canvas",
  "admin.catalogError": "No se pudieron cargar los cursos activos de Canvas.",
  "admin.catalogSearchPlaceholder": "Nombre, código, docente, ID SIS o ID de Canvas",
  "admin.checksHelp":
    "Estas comprobaciones confirman que el servicio es accesible. Un administrador aún debe verificar en Canvas la instalación, los permisos de las claves de desarrollador y la activación del tema.",
  "admin.closePreset": "Cerrar herramienta preconfigurada",
  "admin.commit": "Commit",
  "admin.connectById": "Conectar por URL o ID",
  "admin.connectByIdHelp": "Pega una o más URL o ID de cursos de Canvas, separados por espacios o saltos de línea.",
  "admin.connectCanvas": "Conectar cursos de Canvas",
  "admin.connectCheck": "Conectar y comprobar",
  "admin.connectEntered": "Conectar cursos ingresados",
  "admin.connectError": "No se pudieron conectar los cursos seleccionados.",
  "admin.connectFailure": "no se pudo conectar",
  "admin.connectFailureDetail": "Curso {id}: {error}",
  "admin.connectSelected": "Conectar seleccionados ({count})",
  "admin.connected": "Conectado",
  "admin.connectedLoadError": "No se pudieron cargar los cursos conectados.",
  "admin.connecting": "Conectando…",
  "admin.connections": "Conexión de cursos",
  "admin.createPreset": "Crear herramienta preconfigurada",
  "admin.currentlyAssigned": "Asignado actualmente",
  "admin.deployStep":
    "Despliega el servicio y abre cada comprobación pública anterior. Una comprobación satisfactoria del servicio no demuestra que la instalación en Canvas esté completa.",
  "admin.descriptionPlaceholder": "Calculadora gráfica autorizada",
  "admin.detailedGuide": "Guía detallada",
  "admin.detectorScript": "Script detector de Canvas",
  "admin.detectorStep":
    "Carga el script detector mediante el tema activo de Canvas. Antes de ampliar la implementación, pide a un docente configurar los valores predeterminados del curso y a un estudiante completar la conexión, comprobar el equipo e iniciar una evaluación real con Safe Online Exam.",
  "admin.diagnostics": "Diagnóstico",
  "admin.editNamed": "Editar {name}",
  "admin.extraPages": "Páginas adicionales permitidas para estudiantes",
  "admin.extraPagesHelp":
    "Agrega una página, archivo o sitio web solo si la herramienta lo necesita después de abrirse.",
  "admin.filterConnected": "Filtrar cursos conectados",
  "admin.fixTool": "Corrige esta herramienta antes de guardar: {error}",
  "admin.health": "Estado del servicio",
  "admin.includeUnpublished": "Incluir cursos sin publicar",
  "admin.installVerify": "Instalar y verificar",
  "admin.institutionTool": "Herramienta institucional de evaluación",
  "admin.instructor": "Docente",
  "admin.instructorSetupHelp":
    "Abre la herramienta del curso, conecta Canvas, establece la política de contraseña de salida, selecciona las herramientas del curso y habilita los cuestionarios correspondientes.",
  "admin.loadMore": "Cargar más",
  "admin.loadingCatalog": "Cargando cursos…",
  "admin.ltiConfig": "Configuración LTI",
  "admin.ltiStep":
    "Crea o actualiza la clave de desarrollador LTI 1.3 desde la URL pública de configuración LTI, instala mediante Client ID en la cuenta raíz, verifica ambas ubicaciones de navegación y guarda el ID de despliegue de Canvas en la configuración del servicio.",
  "admin.noMatchingActive": "Ningún curso activo coincide con estos filtros.",
  "admin.noTerm": "Sin período",
  "admin.pasteVideo": "Pega un enlace de YouTube",
  "admin.pendingRevision": "Pendiente",
  "admin.prepareCourse": "Preparar cada curso",
  "admin.presetName": "Nombre de la herramienta",
  "admin.presetSaveError": "No se pudo guardar la herramienta institucional.",
  "admin.publicKeys": "Claves públicas de firma",
  "admin.removeAction": "Retirar",
  "admin.removeAll": "Retirar de todos los cursos conectados",
  "admin.removeSelected": "Retirar seleccionados ({count})",
  "admin.revision": "Revisión",
  "admin.role": "Rol",
  "admin.rolloutError": "No se pudo completar la asignación a los cursos.",
  "admin.rolloutOrder": "Orden detallado de implementación",
  "admin.savePreset": "Guardar herramienta",
  "admin.saving": "Guardando…",
  "admin.schoolTool": "Herramienta institucional de evaluación",
  "admin.scopeDescription": "cuentas, cursos de la cuenta, permisos y detalles de cursos",
  "admin.searchActive": "Buscar cursos activos",
  "admin.secretEmpty": "No hay contraseñas configuradas.",
  "admin.secretExpiry": "Se oculta automáticamente en {seconds} s",
  "admin.secureAddress": "Agrega una dirección segura https://",
  "admin.serviceDescription": "Servicio de seguridad para evaluaciones de Canvas",
  "admin.serviceLaunch": "Accede desde Canvas para gestionar evaluaciones o iniciar evaluaciones seguras.",
  "admin.serviceRunning": "Safe Online Exam está en funcionamiento",
  "admin.serviceStatus": "Estado",
  "admin.serviceStatusTitle": "Estado del servicio",
  "admin.serviceUp": "ACTIVO",
  "admin.setupOverview": "Resumen de configuración",
  "admin.setupResponsibilities": "Responsabilidades de configuración",
  "admin.setupRolesTitle": "Cada rol realiza una parte diferente de la configuración",
  "admin.setupSubtitle": "Guía de implementación por roles para la integración con Canvas.",
  "admin.setupTitle": "Configuración de Safe Online Exam",
  "admin.source": "Código fuente",
  "admin.startHere": "Comienza aquí",
  "admin.startPage": "Página de inicio",
  "admin.startPageHelp": "Esta es la página que abren los estudiantes. Siempre se permite exactamente como se ingresó.",
  "admin.student": "Estudiante",
  "admin.studentScope": "Permiso requerido del estudiante",
  "admin.studentSetupHelp":
    "Conecta Canvas una sola vez desde la navegación del curso. La comprobación opcional del equipo confirma que Safe Online Exam puede abrir la configuración institucional en ese computador.",
  "admin.teacherDescription": "Descripción para docentes",
  "admin.term": "Período académico",
  "admin.testbed": "Entorno de pruebas de desarrollo",
  "admin.testbedAria": "Compilación del entorno de pruebas",
  "admin.tracingOff": "Desactivado",
  "admin.tracingOn": "Trazado del detector activo",
  "admin.unknown": "Desconocido",
  "admin.videoHelp":
    "Pega un enlace de reproducción, compartido, Shorts o inserción. Los estudiantes solo acceden al reproductor; el inicio de sesión y la navegación en YouTube permanecen bloqueados.",
  "admin.videoLink": "Enlace del video de YouTube",
  "admin.videoPlayer": "Reproductor de video",
  "admin.videoRestriction": "Solo están disponibles este video público y los recursos que necesita el reproductor.",
  "admin.workingTree": "árbol de trabajo {hash}",
  "admin.youtubeVideo": "Video de YouTube",
  "instructor.setAnExitPasswordInSettingsBefore":
    "Establece una contraseña de salida en Configuración antes de habilitar Safe Online Exam.",
  "instructor.theSafeOnlineExamSettingCouldNot": "No se pudo actualizar la configuración de Safe Online Exam.",
  "instructor.safeOnlineExamDisabled": "Se deshabilitó Safe Online Exam.",
  "instructor.safeOnlineExamEnabled": "Se habilitó Safe Online Exam.",
  "instructor.safeOnlineExamConfiguredPublishAndCheck":
    "Safe Online Exam está configurado. Publica y verifica el estado en Canvas antes de que los estudiantes comiencen.",
  "instructor.couldNotRefreshCanvasContent": "No se pudo sincronizar el contenido de Canvas.",
  "instructor.courseDefaultsSaved": "Se guardó la configuración predeterminada del curso.",
  "instructor.courseSetupCompleteYouCanNowEnable":
    "Configuración del curso completada. Ya puedes habilitar tu primera evaluación.",
  "instructor.total": "Total",
  "instructor.configured": "Configuradas",
  "instructor.refreshCanvasContent": "Sincronizar contenido de Canvas",
  "instructor.settings": "Configuración",
  "instructor.searchQuizzes": "Buscar cuestionarios",
  "instructor.setAnExitPasswordInCourseDefaults":
    "Establece una contraseña de salida en la configuración predeterminada del curso antes de habilitar Safe Online Exam para estos cuestionarios.",
  "instructor.canvasContent": "Contenido de Canvas",
  "instructor.openInCanvas": "Abrir en Canvas",
  "instructor.quizSettings": "Configuración del cuestionario",
  "instructor.disableSafeOnlineExam": "Deshabilitar Safe Online Exam",
  "instructor.setAnExitPasswordInCourseDefaults2":
    "Establece una contraseña de salida en la configuración predeterminada del curso antes de habilitar Safe Online Exam",
  "instructor.noQuizzesInThisCourse": "No hay cuestionarios en este curso",
  "instructor.noQuizzesFound": "No se encontraron cuestionarios",
  "instructor.tryADifferentSearch": "Prueba con otra búsqueda.",
  "instructor.quizSettingsSaved": "Se guardó la configuración del cuestionario.",
  "instructor.quizResetToCourseDefaults":
    "Se restableció la configuración predeterminada del curso para el cuestionario.",
  "instructor.needsReview": "Requiere revisión",
  "instructor.needsRefresh": "Requiere sincronización",
  "instructor.configuredPublishInCanvas": "Configurado — publicar en Canvas",
  "instructor.configuredNotOpenYet": "Configurado — aún no está abierto",
  "instructor.loadingAssessmentSettings": "Cargando configuración de la evaluación",
  "instructor.loadingAssessmentSettings2": "Cargando configuración de la evaluación…",
  "instructor.welcome": "Bienvenida",
  "instructor.examTools": "Herramientas de evaluación",
  "instructor.firstAssessment": "Primera evaluación",
  "instructor.reviewTheHighlightedPasswordRequirementsBeforeContinuing":
    "Revisa los requisitos de contraseña destacados antes de continuar.",
  "instructor.reviewTheHighlightedPasswordRequirementsBeforeFinishing":
    "Revisa los requisitos de contraseña destacados antes de finalizar la configuración.",
  "instructor.courseSetupCouldNotBeCompleted": "No se pudo completar la configuración del curso.",
  "instructor.letsGetYourCourseReady": "Preparemos tu curso",
  "instructor.youWillSetOneRequiredExitPassword":
    "Establece una contraseña de salida obligatoria, selecciona las herramientas que necesiten los estudiantes y habilita una evaluación.",
  "instructor.setYourCourseExitPassword": "Establece la contraseña de salida del curso",
  "instructor.studentsNeedThisPasswordToLeaveA":
    "Los estudiantes necesitan esta contraseña para salir de una sesión de Safe Online Exam.",
  "instructor.chooseCourseExamTools": "Selecciona las herramientas de evaluación del curso",
  "instructor.addTheApprovedToolsStudentsNeedDuring":
    "Agrega las herramientas autorizadas que necesiten los estudiantes durante la evaluación. Puedes omitir este paso si no necesitan ninguna.",
  "instructor.enableTheFirstAssessment": "Habilita la primera evaluación",
  "instructor.finishThisGuideThenChooseAnAssessment":
    "Finaliza esta guía y selecciona una evaluación de la lista del curso para habilitar Safe Online Exam.",
  "instructor.guidedCourseSetup": "Configuración guiada del curso",
  "instructor.setUpSafeOnlineExam": "Configurar Safe Online Exam",
  "instructor.closeSetup": "Cerrar configuración",
  "instructor.courseSetupProgress": "Progreso de configuración del curso",
  "instructor.whatYouWillSetUp": "Elementos que configurarás",
  "instructor.requiredBeforeAnAssessmentCanBeEnabled": "Obligatoria antes de habilitar una evaluación.",
  "instructor.optionalToolsStudentsCanUseDuringThe":
    "Herramientas opcionales que los estudiantes pueden usar durante la evaluación.",
  "instructor.youCanAlwaysChangeTheseLaterIn":
    "Puedes modificar estas opciones más adelante en la configuración del curso o de cada cuestionario.",
  "instructor.finishLater": "Finalizar más tarde",
  "instructor.back": "Atrás",
  "instructor.saveAndFinish": "Guardar y finalizar",
  "instructor.continue": "Continuar",
  "instructor.examStartPassword": "Contraseña de inicio de la evaluación",
  "instructor.setAQuizspecificStartPassword": "Establecer una contraseña de inicio específica para este cuestionario",
  "instructor.otherwiseThisQuizUsesTheCourseDefault":
    "De lo contrario, se utiliza la configuración predeterminada del curso.",
  "instructor.otherwiseThisQuizHasNoStartPassword": "De lo contrario, el cuestionario no tendrá contraseña de inicio.",
  "instructor.enterAReplacementPasswordOrLeaveBlank":
    "Ingresa una nueva contraseña o deja el campo vacío para conservar la actual",
  "instructor.usingCourseDefault": "Usando la configuración predeterminada del curso",
  "instructor.useADifferentExitPasswordForThis": "Usar una contraseña de salida diferente para este cuestionario",
  "instructor.otherwiseThisQuizUsesTheCourseOr":
    "De lo contrario, se utiliza la contraseña predeterminada del curso o del servidor.",
  "instructor.aCourseQuizOrManagedServerExit":
    "Se requiere una contraseña de salida del curso, del cuestionario o administrada por el servidor mientras Safe Online Exam esté habilitado.",
  "instructor.advancedWebsiteAccess": "Acceso avanzado a sitios web",
  "instructor.useThisOnlyWhenAnExamTool":
    "Utiliza esta opción solo cuando una herramienta de evaluación no permita acceder al recurso.",
  "instructor.allowedUrls": "URL permitidas",
  "instructor.addUrl": "Agregar URL",
  "instructor.toolsForThisQuizOnly": "Herramientas exclusivas de este cuestionario",
  "instructor.addAToolHereWhenItShould":
    "Agrega aquí una herramienta que no deba aparecer en el catálogo del curso. Su política de URL se aplica únicamente a este cuestionario.",
  "instructor.reviewTheHighlightedQuizPasswordRequirementsBefore":
    "Revisa los requisitos de contraseña del cuestionario destacados antes de guardar.",
  "instructor.safeOnlineExamSettingsCouldNotBe": "No se pudo guardar la configuración de Safe Online Exam.",
  "instructor.couldNotResetQuizDefaults": "No se pudo restablecer la configuración del cuestionario.",
  "instructor.closeSettings": "Cerrar configuración",
  "instructor.resetToDefaults": "Restablecer valores predeterminados",
  "instructor.saveSettings": "Guardar configuración",
  "instructor.savedPasswordsCouldNotBeRevealed": "No se pudieron consultar las contraseñas guardadas.",
  "instructor.savedPasswords": "Contraseñas guardadas",
  "instructor.instructoronlyRevealedValuesHideAutomaticallyAfter30":
    "Solo para docentes. Los valores consultados se ocultan automáticamente después de 30 segundos.",
  "instructor.revealing": "Consultando…",
  "instructor.revealSavedPasswords": "Consultar contraseñas guardadas",
  "instructor.start": "Inicio",
  "instructor.exit": "Salida",
  "instructor.hidePasswords": "Ocultar contraseñas",
  "instructor.quiz": "cuestionario",
  "instructor.courseDefault": "valor predeterminado del curso",
  "instructor.managedByServer": "administrada por el servidor",
  "instructor.notSet": "sin configurar",
  "instructor.hiddenManagedDefault": "Contraseña administrada oculta",
  "instructor.notSet2": "Sin configurar",
  "instructor.atLeast5DifferentLettersOrNumbers": "Al menos 5 letras o números diferentes",
  "instructor.noCommonWordsSequencesOrRepeatedPatterns": "Sin palabras comunes, secuencias ni patrones repetidos",
  "instructor.noControlOrInvisibleFormattingCharacters": "Sin caracteres de control ni de formato invisibles",
  "instructor.passwordRequirements": "Requisitos de contraseña",
  "instructor.startAndExitPasswordsMustBeDifferent":
    "Las contraseñas de inicio y salida deben ser diferentes. Utiliza la contraseña de salida únicamente cuando un estudiante necesite autorización para salir de Safe Exam Browser.",
  "instructor.reviewTheHighlightedPasswordRequirementsBeforeSaving":
    "Revisa los requisitos de contraseña destacados antes de guardar.",
  "instructor.courseDefaultsCouldNotBeSaved": "No se pudo guardar la configuración predeterminada del curso.",
  "instructor.courseSettings": "Configuración del curso",
  "instructor.safeOnlineExamCoursePolicy": "Política de Safe Online Exam del curso",
  "instructor.closeDefaults": "Cerrar configuración predeterminada",
  "instructor.closeCourseSettings": "Cerrar configuración del curso",
  "instructor.courseSettingsSections": "Secciones de configuración del curso",
  "instructor.security": "Seguridad",
  "instructor.passwordsAndExits": "Contraseñas y salida",
  "instructor.advanced": "Avanzado",
  "instructor.websiteAccessRules": "Reglas de acceso a sitios web",
  "instructor.approvedStudentTools": "Herramientas autorizadas para estudiantes",
  "instructor.saveDefaults": "Guardar configuración predeterminada",
  "instructor.requireAStartPassword": "Requerir contraseña de inicio",
  "instructor.addASecondCheckBeforeAnAssessment":
    "Agrega una segunda comprobación antes de abrir una evaluación en Safe Online Exam.",
  "instructor.disabled": "Deshabilitada",
  "instructor.thisCoursePasswordIsRequiredBeforeYou":
    "Esta contraseña del curso es obligatoria antes de habilitar Safe Online Exam.",
  "instructor.enterOneToContinue": "Ingresa una para continuar.",
  "instructor.leaveThisBlankToKeepTheCurrent": "Deja el campo vacío para conservar la protección actual.",
  "instructor.enterAnExitPassword": "Ingresa una contraseña de salida",
  "instructor.enterAReplacementPassword": "Ingresa una nueva contraseña",
  "instructor.useExamToolsForStudentResourcesWhenever":
    "Utiliza herramientas de evaluación para los recursos de los estudiantes siempre que sea posible. Agrega URL solo cuando sea necesario.",
  "instructor.instructorCoursesCouldNotBeLoaded": "No se pudieron cargar los cursos del docente.",
  "instructor.thisExamToolCouldNotBeCopied": "No se pudo copiar esta herramienta de evaluación.",
  "instructor.duplicateExamTool": "Duplicar herramienta de evaluación",
  "instructor.closeDuplicateExamTool": "Cerrar duplicación de herramienta",
  "instructor.noNewCopiesWereNeeded": "No fue necesario crear nuevas copias.",
  "instructor.removeAnExistingToolInThoseCourses":
    " Retira una herramienta existente de esos cursos y vuelve a intentarlo.",
  "instructor.tryAgainInAMoment": " Inténtalo nuevamente en unos momentos.",
  "instructor.loadingYourInstructorCourses": "Cargando tus cursos como docente…",
  "instructor.chooseDestinationCourses": "Selecciona los cursos de destino",
  "instructor.canvasVerifiesYourInstructorAccessAgainBefore":
    "Canvas vuelve a verificar tu acceso como docente antes de agregar la herramienta.",
  "instructor.selectAll": "Seleccionar todos",
  "instructor.canvasDidNotFindAnotherActiveCourse": "Canvas no encontró otro curso activo en el que seas docente.",
  "instructor.done": "Listo",
  "instructor.copying": "Copiando…",
  "tools.anyUrlOnDomain": "Cualquier URL del dominio",
  "tools.showUrlShortcut": "Mostrar acceso directo durante la evaluación",
  "tools.urlShortcutLabel": "Nombre del acceso directo",
  "tools.urlShortcutKind": "Tipo de acceso directo",
  "tools.urlShortcutWeb": "Recurso web",
  "tools.urlShortcutZoom": "Sala de supervisión Zoom",
  "tools.urlShortcutHelp": "Solo se autoriza la URL exacta. La apertura de la aplicación depende de la política SEB.",
  "tools.urlShortcutLabelRequired": "Ingresa un nombre para el acceso directo.",
  "tools.urlShortcutInvalidZoom": "Ingresa una URL de reunión Zoom (https://…zoom.us/j/…).",
  "tools.exactUrl": "URL exacta",
  "tools.removeUrl": "Eliminar URL",
  "tools.noExtraUrlsConfigured": "No hay URL adicionales configuradas.",
  "tools.addThePageStudentsShouldOpenThen":
    "Agrega la página que deben abrir los estudiantes y luego indica únicamente las páginas o archivos adicionales que necesita la herramienta en Safe Exam Browser.",
  "tools.addTool": "Agregar herramienta",
  "tools.addYoutubeVideo": "Agregar video de YouTube",
  "tools.newCustomTool": "Nueva herramienta personalizada",
  "tools.enabledByDefault": "Habilitada de forma predeterminada",
  "tools.disabledByDefault": "Deshabilitada de forma predeterminada",
  "tools.schoolPreset": "Herramienta institucional",
  "tools.video": "Video",
  "tools.preloaded": "Precargada",
  "tools.custom": "Personalizada",
  "tools.view": "Ver",
  "tools.name": "Nombre",
  "tools.toolName": "Nombre de la herramienta",
  "tools.pasteAWatchShareShortsOrEmbed":
    "Pega un enlace de reproducción, compartido, Shorts o inserción. Los estudiantes pueden reproducir el video, pero no iniciar sesión ni navegar en YouTube.",
  "tools.thisIsThePageStudentsOpenIt":
    "Esta es la página que abren los estudiantes. Se permite exactamente como se ingresó.",
  "tools.videoonlyAccess": "Acceso exclusivo al video",
  "tools.theSecureBrowserPermitsOnlyTheEmbedded":
    "El navegador seguro permite únicamente el reproductor integrado, la transmisión del video y sus miniaturas.",
  "tools.pasteAValidYoutubeVideoLink": "Pega un enlace válido de video de YouTube",
  "tools.privateAgerestrictedOrSigninrequiredVideosWillNot":
    "Los videos privados, con restricción de edad o que requieren iniciar sesión no funcionarán durante la evaluación.",
  "tools.noAdditionalResourcePaths": "No hay rutas de recursos adicionales.",
  "tools.thisDefinitionIsManagedByYourCanvas":
    "Tu administrador de Canvas gestiona esta definición. Puedes habilitarla o deshabilitarla para el curso.",
  "tools.anythingNotListedHereIsBlockedIncluding":
    "Todo lo que no figure aquí está bloqueado, incluidas páginas no relacionadas y otros sitios web.",
  "tools.duplicateThisToolInOtherInstructorCourses": "Duplicar esta herramienta en otros cursos del docente",
  "tools.saveCourseDefaultsBeforeDuplicatingANew":
    "Guarda la configuración predeterminada del curso antes de duplicar una herramienta nueva o modificada",
  "tools.duplicateToCourses": "Duplicar en cursos",
  "tools.removeTool": "Eliminar herramienta",
  "tools.noToolsConfigured": "No hay herramientas configuradas.",
  "tools.websiteAddress": "Dirección del sitio web",
  "tools.addressToAllow": "Dirección que se permitirá",
  "tools.whatShouldStudentsBeAbleToOpen": "¿Qué deben poder abrir los estudiantes?",
  "tools.thisOnePageOrFile": "Solo esta página o archivo",
  "tools.oneSpecificLink": "Un enlace específico",
  "tools.thisAddressAndRelatedLinks": "Esta dirección y sus enlaces relacionados",
  "tools.anythingUnderOneWebAddress": "Todo lo que esté bajo una dirección web",
  "tools.thisWholeWebsite": "Todo este sitio web",
  "tools.useOnlyWhenOneLinkIsNot": "Utiliza esta opción solo cuando un enlace no sea suficiente",
  "tools.removeThisLocation": "Eliminar esta ubicación",
  "tools.iUnderstandThisLetsStudentsOpenAny":
    "Entiendo que esto permite a los estudiantes abrir cualquier página HTTPS de este sitio web durante la evaluación.",
  "tools.enterTheWebsiteOrExactPageStudents":
    "Ingresa el sitio web o la página exacta que pueden abrir los estudiantes.",
  "tools.useAConcreteWebsiteOrExactHttps":
    "Utiliza un sitio web concreto o una página HTTPS exacta, sin comodines ni expresiones regulares.",
  "tools.useACompleteHttpsAddressWithoutA": "Utiliza una dirección HTTPS completa sin usuario, contraseña ni puerto.",
  "tools.enterACompleteHttpsAddressSuchAs": "Ingresa una dirección HTTPS completa, como https://example.edu/resource.",
  "tools.enterOnlyAConcreteHostnameSuchAs": "Ingresa únicamente un nombre de host concreto, como example.edu.",
  "tools.enterAConcretePublicHostnameSuchAs": "Ingresa un nombre de host público concreto, como example.edu.",
  "tools.enterTheHttpsPageStudentsShouldOpen": "Ingresa la página HTTPS que deben abrir los estudiantes.",
  "tools.useAddYoutubeVideoForAVideo":
    "Utiliza «Agregar video de YouTube» para un video en lugar de agregar una página general de YouTube.",
  "tools.enterACompleteHttpsAddressSuchAs2": "Ingresa una dirección HTTPS completa, como https://example.edu/tool.",
  "tools.pasteAYoutubeWatchShareShortsOr": "Pega un enlace de reproducción, compartido, Shorts o inserción de YouTube.",
  "tools.useOneYoutubeVideoLinkSuchAs":
    "Utiliza un enlace de video de YouTube, como https://youtu.be/VIDEO_ID o https://www.youtube.com/watch?v=VIDEO_ID.",
  "tools.enterThePageFileOrWebsiteStudents":
    "Ingresa la página, archivo o sitio web que pueden utilizar los estudiantes.",
  "tools.useAddYoutubeVideoForAVideo2":
    "Utiliza «Agregar video de YouTube» para un video en lugar de agregarlo como ubicación adicional.",
  "tools.chooseASpecificAddressBelowTheWebsite":
    "Selecciona una dirección específica dentro del sitio web, como https://example.edu/help.",
  "tools.forAWholeWebsiteEnterOnlyIts":
    "Para permitir todo un sitio web, ingresa únicamente su dirección, como example.edu.",
  "tools.confirmThatStudentsMayUseThisWhole":
    "Confirma que los estudiantes pueden utilizar todo este sitio web durante la evaluación.",
  "tools.enterACompleteHttpsAddressSuchAs3": "Ingresa una dirección HTTPS completa, como https://example.edu/page.",
  "tools.thisTool": "Esta herramienta",
  "tools.theAddressAbove": "la dirección anterior",
  "tools.onePublicVideo": "Un video público",
  "tools.startPageOnly": "Solo la página de inicio",
  "tools.thisQuizUsesTheCourseDefaultsCheck":
    "Este cuestionario utiliza la configuración predeterminada del curso. Marca una casilla para realizar una selección específica.",
  "tools.thisQuizHasItsOwnToolSelection":
    "Este cuestionario tiene su propia selección de herramientas. Solo se incluirán las herramientas marcadas en su configuración de Safe Online Exam.",
  "tools.resetToCourseDefaults": "Restablecer configuración predeterminada del curso",
  "tools.courseDefaultEnabled": "Valor predeterminado del curso: habilitada",
  "tools.courseDefaultDisabled": "Valor predeterminado del curso: deshabilitada",
  "instructor.opensDate": "Abre {date}",
  "instructor.closesDate": "Cierra {date}",
  "instructor.readyReadyBlockedConfiguredAndWaitingFor":
    "{ready} listas; {blocked} configuradas y pendientes de su apertura en Canvas.",
  "instructor.readyReadyBlockedConfiguredButNotReady": "{ready} listas; {blocked} configuradas, pero no listas.",
  "instructor.reviewTheWebsiteAccessSettingsBeforeSaving":
    "Revisa la configuración de acceso web antes de guardar. {error}",
  "instructor.reviewTheExamToolSettingsBeforeContinuing":
    "Revisa la configuración de las herramientas antes de continuar. {error}",
  "instructor.reviewTheExamToolSettingsError": "Revisa la configuración de las herramientas. {error}",
  "instructor.nameIsConnectedToCanvasCompleteThe":
    "{name} está conectado a Canvas. Completa la política obligatoria del curso antes de gestionar evaluaciones.",
  "instructor.nameIsConnectedToCanvasReviewThese":
    "{name} está conectado a Canvas. Revisa estos pasos y gestiona los cambios posteriores desde Configuración.",
  "tools.allowedWebsiteIndexError": "Sitio web permitido {index}: {error}",
  "tools.studentsCanOpenOnlyValue": "Los estudiantes solo pueden abrir {value}.",
  "tools.studentsCanOpenValueAndLinksBelow": "Los estudiantes pueden abrir {value} y los enlaces bajo esa dirección.",
  "tools.studentsCanOpenAnyHttpsPageOn": "Los estudiantes pueden abrir cualquier página HTTPS de {value}.",
  "instructor.stepStepOfTotal": "Paso {step} de {total}",
  "instructor.countAssessmentIsAlreadyEnabledFinishThis":
    "Ya hay {count} evaluación habilitada. Finaliza esta guía y utiliza la lista del curso cuando necesites modificarla.",
  "instructor.countAssessmentsAreAlreadyEnabledFinishThis":
    "Ya hay {count} evaluaciones habilitadas. Finaliza esta guía y utiliza la lista del curso cuando necesites modificarlas.",
  "tools.thisIsHostedBy": "Este recurso está alojado en",
  "tools.notTheStartPagesWebsiteStudentsWill":
    ", no en el sitio web de la página de inicio. Los estudiantes podrán abrirlo durante la evaluación.",
  "tools.countAdditionalLocation": "{count} ubicación adicional",
  "tools.countAdditionalLocations": "{count} ubicaciones adicionales",
  "instructor.examTool": "herramienta de evaluación",
  "instructor.copyName": "Copiar {name}",
  "instructor.addedToCountCourse": "Agregada a {count} curso.",
  "instructor.addedToCountCourses": "Agregada a {count} cursos.",
  "instructor.duplicateToCountCourse": "Duplicar en {count} curso",
  "instructor.duplicateToCountCourses": "Duplicar en {count} cursos",
  "instructor.alreadyUpToDateInCountCourse": "Ya está actualizada en {count} curso.",
  "instructor.alreadyUpToDateInCountCourses": "Ya está actualizada en {count} cursos.",
  "instructor.couldNotAddThisToolToCount": "No se pudo agregar esta herramienta a {count} curso.",
  "instructor.couldNotAddThisToolToCount2": "No se pudo agregar esta herramienta a {count} cursos.",
  "instructor.minmaxCharactersAfterSurroundingSpacesAreRemoved":
    "{min}–{max} caracteres después de eliminar espacios al inicio y al final",
  "instructor.differentFromTheSavedStartPasswordChecked":
    "Diferente de la contraseña de inicio guardada (se verifica al guardar)",
  "instructor.differentFromTheSavedExitPasswordChecked":
    "Diferente de la contraseña de salida guardada (se verifica al guardar)",
  "instructor.differentFromTheStartPassword": "Diferente de la contraseña de inicio",
  "instructor.differentFromTheExitPassword": "Diferente de la contraseña de salida",
  "instructor.enterACourseExitPasswordBeforeContinuing":
    "Ingresa una contraseña de salida del curso antes de continuar.",
  "instructor.enterAStartPasswordBeforeContinuing": "Ingresa una contraseña de inicio antes de continuar.",
  "seb.connectCanvas": "Conectar Canvas",
  "seb.authorizeCanvas":
    "Autoriza el acceso a Canvas para que esta herramienta pueda consultar los cuestionarios y establecer los códigos de acceso del curso.",
  "seb.connectResume":
    "Conecta Canvas una sola vez y luego regresa a la evaluación de Safe Online Exam que seleccionaste.",
  "seb.connectStudent":
    "Conecta Canvas una sola vez para abrir las evaluaciones de Safe Online Exam sin volver a iniciar sesión.",
  "seb.connectionWindowClosed":
    "La ventana de conexión con Canvas se cerró antes de finalizar. Vuelve a intentarlo cuando estés listo.",
  "seb.canvasConnected": "Canvas conectado",
  "seb.returningToSoe": "Regresando a Safe Online Exam.",
  "seb.connectionReady":
    "Tu conexión con Canvas está lista. Regresa a Canvas y vuelve a abrir Safe Online Exam desde la navegación del curso o de la cuenta.",
  "seb.returnToCanvas": "Regresar a Canvas",
  "seb.connectionIncomplete": "No se completó la conexión con Canvas",
  "seb.connectionDenied":
    "Canvas no autorizó esta conexión. Regresa a la herramienta del curso y selecciona Conectar Canvas para volver a intentarlo.",
  "seb.returnToCanvasTool": "Regresar a la herramienta de Canvas",
  "seb.assessmentComplete": "Evaluación finalizada",
  "seb.autoQuitHelp": "Safe Exam Browser cerrará esta sesión automáticamente. Si permanece abierta, utiliza el botón.",
  "seb.returnResultsToQuit":
    "Regresa a la página de resultados de la evaluación entregada para terminar de cerrar Safe Exam Browser.",
  "seb.quitBrowser": "Salir de Safe Exam Browser",
  "seb.quittingAutomatically": "Cierre automático",
  "seb.quittingNow": "Cerrando ahora",
  "seb.browserClosing": "Cerrando Safe Exam Browser",
  "seb.browserClosingHelp":
    "Safe Exam Browser debería cerrar esta sesión. Si la ventana permanece abierta, utiliza nuevamente el botón.",
  "seb.quitAgain": "Intentar salir nuevamente",
  "seb.requiredTitle": "Se requiere Safe Exam Browser",
  "seb.optionalCheckBeforeExam":
    "Antes de abrir esta evaluación, puedes realizar la comprobación opcional de este equipo.",
  "seb.openAssessmentHelp":
    "Cuando estés listo, abre la evaluación en Safe Exam Browser. Si el navegador te solicita permiso, autoriza su apertura.",
  "seb.recommendedCheck": "Comprobación del equipo (recomendada)",
  "seb.openBrowser": "Abrir Safe Exam Browser",
  "seb.reopenFromCanvas": "Vuelve a abrir Safe Online Exam desde Canvas e inténtalo nuevamente.",
  "seb.prepareQuizFailed": "No se pudo preparar esta evaluación. Vuelve a abrirla desde Canvas e inténtalo nuevamente",
  "seb.openingBrowserProgress": "Abriendo Safe Exam Browser…",
  "seb.preparing": "Preparando…",
  "seb.launchEnded": "Este enlace de inicio de Safe Exam Browser ha finalizado",
  "seb.launchEndedHelp":
    "Cada enlace de inicio se puede utilizar una sola vez. Regresa a tu curso de Canvas y vuelve a abrir la evaluación si aún la necesitas.",
  "seb.downloadTitle": "Abre tu evaluación segura",
  "seb.downloadHelp":
    "Abre el archivo .seb descargado e introduce la contraseña de inicio proporcionada por tu docente.",
  "seb.downloadFailed": "No fue posible preparar la descarga. Regresa a Canvas e inicia nuevamente la evaluación.",
  "seb.downloadAgain": "Volver a descargar configuración",
  "seb.newLaunch": "Iniciar nuevamente",
  "seb.tryOpeningAgain": "Intentar abrir nuevamente",
  "seb.openingQuiz": "Abriendo tu evaluación",
  "seb.openingSelectedQuizHelp":
    "Safe Exam Browser está abriendo la evaluación seleccionada. Si el navegador lo solicita, selecciona Abrir Safe Exam Browser.",
  "seb.recoveryStudentList": "descárgalo, regresa a tu curso de Canvas y vuelve a abrir la evaluación.",
  "seb.openingBrowser": "Abriendo Safe Exam Browser",
  "seb.openingCheckHelp":
    "Estamos abriendo la comprobación del equipo en Safe Exam Browser. Si el navegador lo solicita, selecciona Abrir Safe Exam Browser.",
  "seb.recoverySetupCheck": "descárgalo, regresa a tu curso y realiza nuevamente la comprobación del equipo.",
  "seb.openingAssessmentHelp":
    "Estamos abriendo tu evaluación en Safe Exam Browser. Si el navegador lo solicita, selecciona Abrir Safe Exam Browser.",
  "seb.recoveryAssessment": "descárgalo, regresa a tu curso de Canvas y vuelve a abrir la evaluación.",
  "seb.openingGenericHelp":
    "Estamos abriendo Safe Exam Browser. Si el navegador lo solicita, selecciona Abrir Safe Exam Browser.",
  "seb.recoveryGeneric": "descárgalo, regresa a tu curso de Canvas y vuelve a abrir la evaluación.",
  "seb.returnToCourse": "Regresar al curso",
  "seb.recoveryInline": "descárgalo, regresa aquí e inténtalo nuevamente.",
  "seb.needBrowser": "¿Necesitas Safe Exam Browser?",
  "seb.downloadBrowser": "Descargar Safe Exam Browser",
  "seb.reopenQuizInSeb": "Vuelve a abrir esta evaluación desde Canvas en Safe Exam Browser.",
  "seb.invalidDestination": "Canvas devolvió un destino de inicio no válido.",
  "seb.cannotOpenQuiz": "Canvas no pudo abrir esta evaluación.",
  "seb.quizNotOpened": "No se pudo abrir la evaluación",
  "seb.connectingToCanvas": "Conectando con Canvas…",
  "seb.renewBeforeCheck": "Debes renovar tu conexión con Canvas antes de comprobar este equipo.",
  "seb.connectionUnverified": "No se pudo verificar la conexión con Canvas.",
  "seb.deviceSetup": "Configuración del equipo",
  "seb.checkTitle": "Comprobación del equipo con Safe Exam Browser",
  "seb.closeCheck": "Cerrar comprobación del equipo",
  "seb.checkIntro":
    "Esta comprobación verifica tu conexión con Canvas y abre una prueba breve de Safe Exam Browser en este equipo.",
  "seb.certificatePasswordPrompt": "Si tu equipo solicita la contraseña del certificado, ingrésala y selecciona",
  "seb.alwaysAllow": "Permitir siempre (Always Allow)",
  "seb.checkBrowserPrompt": "Cuando el navegador lo solicite, selecciona Abrir Safe Exam Browser.",
  "seb.checkKeepOpen": "Mantén abierta la comprobación hasta que finalicen todos los pasos.",
  "seb.checkFinishInstruction":
    "Espera a que la página indique que Safe Online Exam está listo y luego sal de Safe Exam Browser.",
  "seb.checkingCanvas": "Comprobando Canvas…",
  "seb.launchCheck": "Iniciar comprobación con Safe Exam Browser",
  "seb.reconnectCanvas": "Reconectar Canvas",
  "seb.checkConfigOpened": "Configuración de Safe Online Exam abierta",
  "seb.checkEncryptedOpened": "Se abrió correctamente el archivo de configuración protegido mediante certificado.",
  "seb.checkUnencryptedOpened":
    "Se abrió correctamente el archivo de configuración. El cifrado mediante certificado está deshabilitado en este entorno.",
  "seb.checkRuntimeLabel": "Safe Exam Browser detectado",
  "seb.checkRuntimePending": "Comprobando la ejecución y la identidad de Safe Exam Browser.",
  "seb.checkStorageLabel": "Almacenamiento del navegador disponible",
  "seb.checkStoragePending":
    "Comprobando el almacenamiento de sesión utilizado durante las redirecciones de la evaluación.",
  "seb.checkConnectivityLabel": "Servicio LTI accesible",
  "seb.checkConnectivityPending": "Comprobando la conexión segura con el servicio Safe Online Exam.",
  "seb.checkConfigKeyLabel": "Clave de configuración verificada",
  "seb.checkConfigKeyPending": "Comprobando que el servidor pueda verificar esta configuración específica.",
  "seb.checkEncryptedLoaded": "Se descifró y cargó el archivo de configuración protegido mediante certificado.",
  "seb.checkUnencryptedLoaded":
    "Se cargó el archivo de configuración. El cifrado mediante certificado está deshabilitado en este entorno.",
  "seb.checkRuntimePassed": "Safe Exam Browser está listo para Safe Online Exam.",
  "seb.checkRuntimeFailed": "Esta página no se está ejecutando dentro de Safe Exam Browser.",
  "seb.checkStoragePassed": "El almacenamiento de sesión funciona correctamente.",
  "seb.checkStorageFailed": "El almacenamiento de sesión no está disponible en esta sesión del navegador seguro.",
  "seb.checkConnectivityPassed": "El servicio Safe Online Exam respondió correctamente.",
  "seb.checkConnectivityFailed": "No se pudo acceder al servicio Safe Online Exam desde esta sesión.",
  "seb.checkConfigKeyPassed": "El servidor verificó esta configuración específica de Safe Online Exam.",
  "seb.checkConfigKeyFailed":
    "El servidor no pudo verificar esta configuración. Vuelve a abrir la comprobación del equipo desde Canvas.",
  "seb.checkReady": "Safe Online Exam está listo",
  "seb.checkRunning": "Comprobando Safe Online Exam",
  "seb.checkReadyHelp":
    "Este equipo puede abrir configuraciones cifradas de Safe Online Exam y verificarlas con el servicio.",
  "seb.checkRunningHelp": "Mantén abierta esta ventana mientras se ejecutan las comprobaciones del equipo.",
  "student.reminderDismissFailed": "No se pudo cerrar el recordatorio. Inténtalo nuevamente.",
  "student.beforeFirstQuiz": "Antes de tu primera evaluación",
  "student.checkComputerTitle": "Comprueba tu equipo antes de la evaluación",
  "student.checkComputerHelp":
    "La comprobación opcional verifica tu conexión con Canvas y que Safe Online Exam pueda abrir el archivo de configuración institucional en Safe Exam Browser.",
  "student.runCheck": "Comprobar equipo",
  "student.dismissCheckReminder": "Cerrar recordatorio de comprobación del equipo",
  "student.quizzes": "Evaluaciones",
  "student.openQuizzesHelp": "Abre cada evaluación en Safe Exam Browser.",
  "student.availabilityIncomplete":
    "No se pudo comprobar la disponibilidad de algunas evaluaciones. Vuelve a abrir Safe Online Exam en unos momentos.",
  "student.canvasQuiz": "Cuestionario de Canvas",
  "student.browserRequired": "Requiere Safe Exam Browser",
  "student.launch": "Iniciar evaluación",
  "student.quizzesUnverified": "No se pudo comprobar la disponibilidad de las evaluaciones",
  "student.noQuizzes": "No hay evaluaciones disponibles",
  "student.reopenLater": "Vuelve a abrir Safe Online Exam en unos momentos.",
  "student.noQuizzesHelp": "En este momento no tienes evaluaciones de Safe Online Exam disponibles en este curso.",
  "common.dismissGuidance": "Cerrar aviso",
  "common.dismissNotification": "Cerrar notificación",
  "api.canvasAuthorizationRequired":
    "Debes volver a conectar Canvas antes de continuar. Reconecta Canvas e inténtalo nuevamente.",
  "api.canvasPermissionDenied":
    "Canvas bloqueó esta acción porque la integración no dispone del permiso requerido. Solicita a un administrador de Canvas que revise los permisos de la clave de desarrollador.",
  "api.canvasSessionExpired": "Tu conexión con Canvas ha caducado. Reconecta Canvas e inténtalo nuevamente.",
  "api.canvasReadinessFailed":
    "Canvas no pudo confirmar esta conexión en este momento. Verifica tu conexión e inténtalo nuevamente en unos momentos.",
  "api.assessmentUnavailable":
    "Canvas no tiene disponible esta evaluación para tu cuenta. Si se acaba de publicar, actualiza Canvas e inténtalo nuevamente en unos segundos. De lo contrario, solicita a tu docente que revise la publicación, las fechas de disponibilidad y las asignaciones diferenciadas.",
  "api.canvasAvailabilityUnverified":
    "No se pudo verificar la disponibilidad en Canvas en este momento. Espera unos momentos, regresa a Canvas e inténtalo nuevamente.",
  "api.configUnavailable":
    "Esta configuración de Safe Online Exam ya no está vigente. Regresa a Canvas y vuelve a abrir la evaluación desde la herramienta del curso.",
  "api.assessmentMissing":
    "Esta evaluación ya no está disponible. Sincroniza el contenido del curso e inténtalo nuevamente.",
  "api.sebNotEnabled":
    "Safe Online Exam no está habilitado para esa evaluación. Habilítalo en la configuración del curso e inténtalo nuevamente.",
  "api.invalidWebsitePolicy":
    "No se pudieron guardar uno o más permisos de acceso a sitios web. Revisa cada URL destacada e inténtalo nuevamente.",
  "api.invalidToolPolicy":
    "No se pudo guardar una herramienta porque su página de inicio o un enlace adicional no está permitido. Revisa cada URL destacada e inténtalo nuevamente.",
  "api.passwordPolicyViolation":
    "La nueva contraseña no cumple todos los requisitos indicados. Revisa la lista de requisitos e inténtalo nuevamente.",
  "api.exitPasswordRequired":
    "Establece una contraseña de salida válida para el curso o la evaluación antes de habilitar Safe Online Exam.",
  "api.exitPasswordWeak":
    "La contraseña de salida guardada ya no cumple la política de contraseñas. Reemplázala en la configuración del curso.",
  "api.courseToolLimit": "Este curso ya tiene 16 herramientas de evaluación. Retira una antes de agregar otra.",
  "api.courseCopyLimit":
    "Selecciona un máximo de 100 cursos a la vez y copia esta herramienta en otro grupo de cursos después.",
  "api.courseCopyTargetsRequired":
    "Selecciona al menos un curso en el que seas docente antes de duplicar esta herramienta.",
  "api.courseCopySourceSelected": "El curso actual ya tiene esta herramienta. Selecciona uno o más cursos diferentes.",
  "api.courseCopyTargetDenied":
    "Canvas ya no pudo confirmar tu acceso como docente a uno o más cursos seleccionados. Actualiza la lista e inténtalo nuevamente.",
  "api.courseCopyNotAllowed":
    "Las herramientas de evaluación administradas por la institución no pueden duplicarse desde la configuración del curso.",
  "api.courseToolMissing":
    "Esta herramienta de evaluación ya no está guardada en el curso. Actualiza la configuración e inténtalo nuevamente.",
  "api.courseResetInProgress":
    "Un administrador de Canvas está restableciendo este curso. Espera a que finalice el proceso y vuelve a abrir Safe Online Exam desde Canvas.",
  "api.courseUpdateInProgress":
    "Hay otra actualización del curso en proceso. Espera unos momentos, sincroniza el curso e inténtalo nuevamente.",
  "api.courseUpdateVerifyRequired":
    "No se pudo confirmar la actualización del curso. Sincroniza el curso y verifica su configuración actual.",
  "api.courseResetConfirmationRequired":
    "Ingresa el ID del curso de Canvas exactamente como aparece antes de iniciar el restablecimiento.",
  "api.courseResetCanvasFailed":
    "Canvas no pudo deshabilitar todas las evaluaciones. No se eliminaron los registros del curso; sincroniza el curso e inténtalo nuevamente.",
  "api.courseResetAssessmentBusy":
    "Hay una actualización de evaluación en proceso. Espera a que finalice, sincroniza el curso e intenta nuevamente el restablecimiento.",
  "api.courseResetVerifyRequired":
    "No se pudo confirmar el restablecimiento. Es posible que haya finalizado; sincroniza el curso y verifica los códigos de acceso de las evaluaciones en Canvas antes de reintentar.",
  "api.networkError": "No se pudo acceder al servicio Safe Online Exam. Verifica tu conexión e inténtalo nuevamente.",
  "api.unauthorized":
    "Tu sesión de Canvas no permite completar esta acción. Vuelve a abrir la herramienta desde Canvas e inténtalo nuevamente.",
  "api.notFound": "El elemento solicitado ya no está disponible. Actualiza la página e inténtalo nuevamente.",
  "api.conflict":
    "No se pudo aplicar este cambio porque la configuración actual requiere revisión. Actualiza la página, revisa la configuración e inténtalo nuevamente.",
  "api.tooManyRequests":
    "Se realizaron demasiadas solicitudes en poco tiempo. Espera unos momentos e inténtalo nuevamente.",
  "api.serverError":
    "El servicio Safe Online Exam no pudo completar la solicitud. Inténtalo nuevamente en unos momentos; si el problema persiste, contacta a tu administrador.",
  "api.recoveryReconnectCourse": "Debes volver a conectar Canvas antes de actualizar este curso.",
  "api.recoveryPermissionDenied":
    "Canvas aceptó tu conexión, pero bloqueó esta actualización. Un administrador de Canvas debe verificar los permisos de la clave de desarrollador.",
  "api.openSetupGuide": "Abrir guía de configuración",
  "api.recoveryRenewStudent":
    "Debes renovar tu conexión con Canvas antes de que Safe Online Exam pueda abrir esta evaluación.",
  "api.recoveryReadinessFailed":
    "Canvas no pudo verificar la conexión en este momento. Inténtalo nuevamente o regresa a Canvas y reconecta más tarde.",
  "api.recoveryAvailabilityUnverified":
    "No se pudo verificar la disponibilidad en Canvas. Espera unos momentos, regresa a Canvas e inténtalo nuevamente.",
  "seb.secondsRemaining": "Quedan {seconds} s",
  "seb.sessionStartRecovery": "{error} Sal de Safe Exam Browser, regresa a Canvas e inicia nuevamente la evaluación.",
  "seb.recoveryHelp": "Si no se abrió, {nextStep}",
  "api.fallback": "{message}. Verifica tu conexión e inténtalo nuevamente.",
  "password.tooShort": "La {password} debe tener al menos {min} caracteres.",
  "password.tooLong": "La {password} debe tener como máximo {max} caracteres.",
  "password.controlCharacter":
    "La {password} no puede contener caracteres de control, de formato invisibles ni separadores de línea.",
  "password.predictable":
    "La {password} debe contener al menos 5 letras o números diferentes y evitar palabras comunes, secuencias o patrones repetidos. Se permiten contraseñas formadas únicamente por letras o únicamente por números.",
  "seb.checkReadyUnencryptedHelp":
    "Este equipo puede abrir configuraciones de Safe Online Exam y verificarlas con el servicio.",
  "password.serverReuse":
    "Las contraseñas de inicio y salida deben ser diferentes. No entregues a los estudiantes la contraseña que autoriza salir de SEB.",
  "detector.startExam": "Iniciar evaluación segura",
  "detector.resumeExam": "Continuar evaluación segura",
  "detector.overviewTitle": "Esta evaluación requiere Safe Exam Browser",
  "detector.overviewHelp": "Esta evaluación debe realizarse en Safe Exam Browser.",
  "detector.launchUnavailable":
    "Safe Online Exam no pudo localizar su instalación en este curso de Canvas. Recarga esta página o solicita ayuda a tu docente o al administrador de Canvas.",
  "detector.openBrowser": "Abrir Safe Exam Browser",
  "detector.needsAttention": "Safe Online Exam requiere atención",
  "detector.openOrReview":
    "Abre esta evaluación en Safe Exam Browser o permanece aquí para revisar tus intentos anteriores.",
  "detector.openAssessment": "Abre esta evaluación en Safe Exam Browser.",
  "detector.viewQuiz": "Ver página de la evaluación",
  "detector.back": "Regresar",
  "detector.reload": "Recargar página",
  "detector.quizIdentificationFailed":
    "No se pudo identificar la página de la evaluación. Vuelve a abrirla mediante Safe Online Exam o solicita ayuda a tu docente.",
  "detector.verifyFailed":
    "Safe Online Exam no pudo verificar la configuración de esta evaluación. Vuelve a abrirla mediante Safe Online Exam o solicita ayuda a tu docente.",
  "detector.codeUnavailable":
    "No se pudo obtener el código de acceso de la evaluación. Recarga la evaluación en SEB o solicita ayuda a tu docente.",
  "detector.codeNetworkError":
    "No se pudo obtener el código de acceso de la evaluación. Comprueba tu conexión, recarga la evaluación en SEB o solicita ayuda a tu docente.",
  "detector.configKeyUnavailable":
    "Safe Online Exam no pudo leer la clave de configuración (Config Key) de esta evaluación. Vuelve a abrirla desde Canvas mediante el enlace de Safe Online Exam.",
  "detector.proofNetworkError":
    "Safe Online Exam no pudo verificar la configuración porque falló la solicitud de verificación. Comprueba tu conexión y vuelve a abrir la evaluación mediante Safe Online Exam.",
  "detector.configInvalid":
    "No se pudo verificar esta configuración de Safe Online Exam. Puede estar desactualizada, ser incorrecta o haber sido modificada. Vuelve a abrir la evaluación desde Canvas mediante el enlace de Safe Online Exam.",
  "detector.canvasExpired":
    "Tu conexión con Canvas ha expirado. Regresa a Canvas, vuelve a conectar Safe Online Exam y abre nuevamente la evaluación.",
  "detector.submitUnavailable":
    "No se pudo activar el botón de envío de Canvas. Inténtalo nuevamente o vuelve a abrir la evaluación mediante Safe Online Exam.",
  "detector.beginUnavailable":
    "Se ingresó el código de acceso, pero Canvas no mostró el botón de inicio. Inténtalo nuevamente o vuelve a abrir la evaluación mediante Safe Online Exam.",
  "detector.accessFieldMissing":
    "No se encontró el campo de código de acceso de Canvas. Recarga la evaluación en SEB o solicita ayuda a tu docente.",
  "detector.errorTitle": "Ha ocurrido un inconveniente",
  "detector.success": "Comprobación satisfactoria",
  "detector.preparingQuiz": "Preparando tu evaluación",
  "detector.autoFillFailed":
    "No se pudo ingresar automáticamente el código de acceso. Vuelve a abrir la evaluación mediante Safe Online Exam o solicita ayuda a tu docente.",
  "detector.enteringQuiz": "Ingresando a tu evaluación.",
  "detector.enteringCode": "Ingresando automáticamente el código de acceso.",
  "detector.retry": "Reintentar",
  "detector.examTools": "Herramientas de evaluación",
  "detector.dragTools": "Arrastra para mover las herramientas de evaluación",
  "detector.moveTools": "Mover herramientas a la esquina disponible más adecuada",
  "detector.collapseTools": "Contraer herramientas",
  "detector.expandTools": "Expandir herramientas",
  "detector.collapseExamTools": "Contraer herramientas de evaluación",
  "detector.expandExamTools": "Expandir herramientas de evaluación",
  "detector.approvedTool": "herramienta autorizada",
  "detector.toolsAvailable": "{count} disponibles",
  "detector.openTool": "Abrir {name}",
  "detector.submissionUnconfirmed": "No pudimos confirmar el envío de tu evaluación",
  "detector.classicSubmissionHelp":
    "Safe Exam Browser permanece abierto. No vuelvas a enviar la evaluación. Regresa a ella y solicita ayuda a tu supervisor o docente.",
  "detector.returnQuiz": "Regresar a la evaluación",
  "detector.submittingQuiz": "Enviando tu evaluación",
  "detector.newSubmissionWaiting":
    "Esperando que Canvas confirme el envío. Safe Exam Browser se cerrará automáticamente cuando finalice.",
  "detector.classicSubmissionWaiting":
    "Espera mientras tus respuestas se envían a Canvas. No cierres Safe Exam Browser.",
  "detector.submissionPending": "Envío aún no confirmado",
  "detector.newSubmissionHelp":
    "Safe Exam Browser permanece abierto. Regresa a la evaluación para comprobar si Canvas muestra algún mensaje y, si es necesario, vuelve a enviarla.",
  "detector.working": "Procesando",
  "server.quiz.invalidUrl":
    "Las URL permitidas deben ser URL HTTPS exactas o dominios concretos; no se permiten expresiones regulares ni comodines",
  "server.quiz.invalidDomain": "Las reglas de dominios de SEB deben utilizar nombres de host concretos, sin comodines",
  "server.quiz.invalidTool":
    "Las herramientas externas deben utilizar una URL HTTPS de inicio exacta y rutas de recursos seguras explícitas",
  "server.quiz.quizToolsList": "Las herramientas exclusivas de la evaluación deben proporcionarse como una lista",
  "server.quiz.toolIdsList":
    "La selección de herramientas debe ser una lista de identificadores de herramientas del curso",
  "server.quiz.copyTargetRequired": "Selecciona al menos un curso en el que seas docente.",
  "server.quiz.copyTargetInvalid": "Selecciona uno o más cursos válidos en los que seas docente.",
  "server.quiz.copyLimit": "Copia una herramienta de evaluación a un máximo de {limit} cursos a la vez.",
  "server.quiz.reauthorize":
    "Canvas rechazó la autorización guardada. Autoriza nuevamente el acceso a Canvas para continuar.",
  "server.quiz.permissionDenied":
    "Canvas rechazó esta solicitud. La autorización guardada es válida, pero falta un permiso requerido en la clave de desarrollador o Canvas denegó el permiso del usuario en el curso. Verifica los permisos de la API de Canvas y vuelve a autorizar el acceso.",
  "server.quiz.refreshed": "Datos de las evaluaciones actualizados correctamente",
  "server.quiz.copyDifferentCourse": "Selecciona un curso diferente para copiar esta herramienta de evaluación.",
  "server.quiz.copyTargetDenied": "Uno o más de los cursos seleccionados ya no están disponibles para ti como docente.",
  "server.quiz.userMismatch": "El usuario no coincide",
  "server.quiz.toolsManagedInCourse":
    "Las definiciones de herramientas de evaluación se administran en la configuración del curso",
  "server.quiz.idRequired": "Se requiere quizId o contentId",
  "server.quiz.courseMismatch": "El curso no coincide",
  "server.quiz.assessmentMissing": "No se encontró la evaluación",
  "server.quiz.enabledReady": "Safe Online Exam está habilitado y listo.",
  "server.quiz.enabledNotReady":
    "Safe Online Exam está configurado. Publica la evaluación y verifica su disponibilidad en Canvas antes de que los estudiantes comiencen.",
  "server.quiz.settingMissing": "No se encontró una configuración de Safe Online Exam para esta evaluación",
  "server.quiz.disabled": "Safe Online Exam deshabilitado.",
  "server.quiz.notEnabled": "Safe Online Exam no está habilitado para esta evaluación",
  "server.quiz.codeRegenerated":
    "Se regeneró el código de acceso de Safe Online Exam. Los estudiantes deben volver a abrir la evaluación desde Canvas.",
  "server.quiz.toolMissing": "No se encontró la herramienta de evaluación",
  "server.quiz.copyManagedDenied":
    "Las herramientas de evaluación administradas por la institución no se pueden copiar desde la configuración del curso.",
  "server.seb.requiredTitle": "Se requiere Safe Exam Browser",
  "server.seb.openingQuiz": "Abriendo tu evaluación",
  "server.seb.reopenQuiz": "Vuelve a abrir la evaluación desde Canvas",
  "server.seb.expiredLink": "Este enlace de lanzamiento ha expirado o ya fue utilizado.",
  "server.seb.freshLaunch": "Abre esta evaluación en Safe Exam Browser iniciando un nuevo lanzamiento desde Canvas.",
  "server.seb.launchRateLimit":
    "Demasiadas solicitudes de inicio. Espera un momento y vuelve a abrir la evaluación desde Canvas.",
  "server.seb.invalidLaunch": "El lanzamiento no pudo verificarse, ha expirado o ya fue utilizado.",
  "server.seb.settingsChanged": "La configuración de la evaluación cambió.",
  "server.seb.quizUnavailable": "Canvas ya no tiene disponible esta evaluación para tu cuenta.",
  "server.seb.cannotOpenQuiz": "Canvas no pudo abrir esta evaluación.",
  "server.seb.setupCheckTitle": "Comprobación de configuración de Safe Online Exam",
  "server.seb.closingTitle": "Cerrando Safe Exam Browser",
  "server.seb.openingTitle": "Abriendo Safe Exam Browser",
  "server.seb.completedTitle": "Evaluación finalizada",
  "server.seb.verifiedLaunch": "Se requiere un lanzamiento de Canvas verificado",
  "server.seb.connectionRequired": "Debes conectar Canvas antes de abrir Safe Online Exam.",
  "server.seb.notConfigured": "Safe Online Exam no está configurado completamente para esta evaluación.",
  "server.seb.configChanged": "La configuración de Safe Online Exam cambió mientras se preparaba el lanzamiento.",
  "server.seb.exclusiveSessionDenied":
    "Ya existe una sesión exclusiva reservada o tu conexión ha cambiado. Contacta al supervisor de la evaluación.",
  "server.seb.configRateLimit": "Demasiadas solicitudes de configuración",
  "server.seb.availabilityUnverified": "No se pudo verificar la disponibilidad en Canvas en este momento.",
  "server.seb.assessmentUnavailable":
    "Canvas no tiene disponible esta evaluación para tu cuenta en este momento. Si acaba de publicarse, actualiza Canvas y vuelve a intentarlo en unos segundos.",
  "server.seb.authorizationRequired": "Se requiere autorización de Canvas antes de abrir esta evaluación.",
  "server.seb.verifiedStudent": "Se requiere un lanzamiento de estudiante verificado por Canvas",
  "server.seb.handoffUnavailable": "La transferencia de sesión de Canvas no está disponible",
  "server.seb.reconnect": "Debes conectar Canvas nuevamente antes de utilizar Safe Online Exam.",
  "server.seb.connectionUnverified": "Canvas no pudo verificar la conexión de la sesión del estudiante.",
  "server.seb.launchBeforeDownload":
    "Abre esta evaluación desde Canvas antes de descargar su configuración de Safe Online Exam.",
  "server.seb.invalidGrant": "Autorización de configuración no válida o expirada",
  "server.seb.availabilityExpired":
    "La verificación de disponibilidad del estudiante en Canvas expiró. Regresa a Canvas y vuelve a abrir la evaluación.",
  "server.seb.connectionUnavailable":
    "La conexión con Canvas ya no está disponible. Vuelve a abrir Safe Online Exam desde Canvas para continuar.",
  "server.seb.sessionUnavailable":
    "La creación de sesiones de Canvas no está disponible temporalmente. Regresa a Canvas y vuelve a intentarlo.",
  "server.seb.configGenerationFailed":
    "No se pudo generar esta configuración de Safe Online Exam. Solicita al docente que verifique la configuración de la evaluación.",
  "server.seb.certificateMissing":
    "No se ha configurado el certificado de cifrado de configuraciones de Safe Online Exam",
  "server.seb.setupRateLimit": "Demasiadas solicitudes de configuración de comprobación",
  "server.seb.setupGenerationFailed": "No se pudo generar la configuración de comprobación de Safe Online Exam.",
  "server.seb.invalidSetupProof":
    "No se pudo verificar esta configuración de comprobación de Safe Online Exam. Vuelve a abrir la comprobación desde Canvas mediante el botón de Safe Online Exam.",
  "server.seb.launchFromCanvas": "Abre esta evaluación desde Canvas.",
  "server.seb.toolRateLimit": "Demasiadas solicitudes de herramientas de Safe Online Exam",
  "server.seb.requirementRateLimit": "Demasiadas comprobaciones de requisitos de Safe Online Exam",
  "server.seb.proofRateLimit": "Demasiadas solicitudes de verificación de Safe Online Exam",
  "server.seb.invalidAccessProof": "Prueba de acceso de Safe Online Exam no válida o expirada",
  "server.seb.codeRateLimit": "Demasiadas solicitudes de códigos de acceso de Safe Online Exam",
  "server.seb.proofPostRequired": "Utiliza POST para canjear una prueba de acceso de Safe Online Exam",
  "server.seb.invalidConfigProof":
    "No se pudo verificar esta configuración de Safe Online Exam. Puede estar desactualizada, ser incorrecta o haber sido modificada. Descarga una nueva configuración desde Canvas y vuelve a abrir la evaluación.",
  "server.seb.availabilityNoLongerVerified": "La disponibilidad de esta evaluación en Canvas ya no está verificada.",
  "server.seb.proofSettingsChanged":
    "La configuración de Safe Online Exam cambió mientras se preparaba esta verificación.",
  "server.seb.notRequired": "Safe Online Exam no es obligatorio para esta evaluación",
  "server.seb.codeMissing": "No se ha configurado un código de acceso para esta evaluación",
  "server.seb.releaseSettingsChanged":
    "La configuración de Safe Online Exam cambió antes de que se pudiera entregar el código de acceso.",
  "server.oauth.launchRequired": "Se requiere un lanzamiento de Canvas validado",
  "server.oauth.instructorRequired": "Se requiere acceso de docente",
  "server.oauth.sessionRequired": "Se requiere una sesión de Canvas validada",
  "server.oauth.identityMismatch": "La identidad OAuth no coincide con el lanzamiento validado de Canvas",
  "server.oauth.studentRequired": "Se requiere acceso de estudiante",
  "server.oauth.adminRequired": "Se requiere acceso de administrador de la cuenta raíz",
  "server.oauth.errorTitle": "Error de autorización de Canvas",
  "server.oauth.connectedTitle": "Canvas conectado",
  "server.oauth.verificationFailed":
    "No se pudo verificar la autorización de Canvas. Regresa a Canvas y vuelve a intentarlo.",
  "server.oauth.clientIdMissing": "No se ha configurado el identificador de cliente OAuth de la API de Canvas",
  "server.oauth.openFromTool": "Abre la autorización de Canvas desde la herramienta Safe Online Exam.",
  "server.lti.adminAuthorizationTitle": "Se requiere autorización de administrador de Canvas",
  "server.lti.adminAuthorizationMessage":
    "Autoriza el acceso a Canvas para que el panel institucional pueda localizar cursos y realizar las acciones de recuperación autorizadas.",
  "server.lti.adminTitle": "Administración de Safe Online Exam",
  "server.lti.courseAuthorizationMessage":
    "Autoriza el acceso a Canvas para que esta herramienta pueda consultar evaluaciones y establecer códigos de acceso.",
  "server.lti.requiredTitle": "Se requiere Safe Online Exam",
  "server.lti.connectTitle": "Conectar Canvas",
  "server.lti.launchRateLimit": "Demasiados intentos de lanzamiento LTI",
  "server.lti.loginRateLimit": "Demasiadas solicitudes de inicio de sesión LTI",
  "server.page.invalidEnvelopeTitle": "Lanzamiento LTI no válido",
  "server.page.invalidEnvelopeHtml":
    "<h1>Lanzamiento LTI no válido</h1><p>La estructura del lanzamiento no es válida.</p>",
  "server.page.launchErrorTitle": "Error de lanzamiento LTI",
  "server.page.launchErrorHtml":
    "<h1>Error de lanzamiento LTI</h1><p>Canvas no pudo completar este lanzamiento. Regresa al curso y vuelve a abrir Safe Online Exam. Si el problema continúa, solicita a un administrador de Canvas que verifique la instalación de la aplicación.</p>",
  "server.page.missingIdTokenTitle": "Error de lanzamiento LTI",
  "server.page.missingIdTokenHtml": "<h1>Error de lanzamiento LTI</h1><p>Canvas no proporcionó un id_token de LTI.</p>",
  "server.page.loginParamsTitle": "Error de inicio de sesión LTI",
  "server.page.loginParamsHtml":
    "<h1>Error de inicio de sesión LTI</h1><p>Canvas no proporcionó los parámetros de inicio de sesión OIDC requeridos.</p>",
  "server.page.invalidPlatformTitle": "Error de inicio de sesión LTI",
  "server.page.invalidPlatformHtml": "<h1>Error de inicio de sesión LTI</h1><p>Plataforma o destino LTI no válido.</p>",
  "server.page.launchRoleTitle": "Lanzamiento LTI",
  "server.page.launchRoleHtml":
    "<h1>Lanzamiento recibido</h1><p>Tu rol en Canvas no está autorizado para utilizar esta herramienta.</p>",
  "server.page.launchRequiredTitle": "Se requiere un lanzamiento de Canvas",
  "server.page.launchRequiredHtml":
    "<h1>Se requiere un lanzamiento de Canvas</h1><p>Vuelve a abrir esta evaluación desde Canvas.</p>",
  "server.page.exitUnavailableTitle": "Enlace de salida no disponible",
  "server.page.exitUnavailableHtml":
    "<h1>Enlace de salida no disponible</h1><p>Regresa a la página de resultados de la evaluación enviada o solicita ayuda al supervisor.</p>",
  "server.page.exitUnavailableShortTitle": "Enlace de salida no disponible",
  "server.page.exitUnavailableShortHtml": "<h1>Enlace de salida no disponible</h1>",
  "server.page.contentMissingTitle": "No se encontró el contenido del lanzamiento",
  "server.page.contentMissingHtml": "<h1>No se encontró el contenido del lanzamiento</h1>",
  "server.page.reopenTitle": "Se requiere un lanzamiento de Canvas",
  "server.page.reopenHtml":
    "<h1>Vuelve a abrir esta evaluación desde Canvas</h1><p>Regresa al curso en Canvas y selecciona la evaluación para iniciar un nuevo lanzamiento.</p>",
  "server.page.quitManualTitle": "Utiliza Safe Online Exam para salir",
  "server.page.quitManualHtml":
    "<h1>La salida automática no está disponible</h1><p>Utiliza el comando de salida de Safe Exam Browser y la contraseña proporcionada por el supervisor.</p>",
  "server.page.reconnectTitle": "Volver a conectar Canvas",
  "server.page.reconnectHtml":
    "<h1>Se requiere la conexión con Canvas.</h1><p>Regresa a Canvas, vuelve a conectar Safe Online Exam e inicia nuevamente esta evaluación.</p>",
  "server.page.availabilityTitle": "Disponibilidad de Canvas no verificada",
  "server.page.availabilityHtml":
    "<h1>No se pudo verificar la disponibilidad en Canvas.</h1><p>Espera un momento, regresa a Canvas y vuelve a intentarlo.</p>",
  "server.seb.videoMissing": "No se encontró el video",
  "server.seb.notConfiguredShort": "Safe Online Exam no está configurado completamente para esta evaluación",
  "server.seb.configChangedShort": "La configuración de Safe Online Exam cambió mientras se preparaba el lanzamiento",
  "server.page.deepLinkTitle": "Enlaces profundos retirados",
  "server.page.deepLinkHtml":
    "<h1>Enlaces profundos retirados</h1><p>Utiliza Safe Online Exam desde la navegación del curso para administrar los requisitos de evaluación segura.</p>",
  "server.page.canvasConfigTitle": "Error de configuración de Canvas",
  "server.page.canvasConfigHtml":
    "<h1>Error de configuración de Canvas</h1><p>Canvas no proporcionó la identidad firmada del usuario requerida. Solicita a un administrador de Canvas que actualice la configuración de la clave de desarrollador LTI de esta herramienta y vuelve a abrirla desde Canvas.</p>",
  "server.page.forbiddenCourseTitle": "Acceso denegado",
  "server.page.forbiddenCourseHtml":
    "<h1>Acceso denegado</h1><p>Vuelve a abrir esta herramienta desde la navegación del curso en Canvas.</p>",
  "server.page.forbiddenIdentityTitle": "Acceso denegado",
  "server.page.forbiddenIdentityHtml":
    "<h1>Acceso denegado</h1><p>La identidad del lanzamiento no coincide con esta sesión.</p>",
  "server.page.authorizationTitle": "Se requiere autorización de Canvas",
  "server.page.authorizationHtml":
    "<h1>Se requiere autorización de Canvas</h1><p>Abre esta herramienta desde un curso de Canvas.</p>",
  "server.page.invalidAssessmentLaunchTitle": "Lanzamiento LTI no válido",
  "server.page.invalidAssessmentLaunchHtml":
    "<h1>Lanzamiento LTI no válido</h1><p>Abre esta evaluación desde Canvas.</p>",
  "server.page.assessmentLaunchRequiredTitle": "Se requiere un lanzamiento de Canvas",
  "server.page.assessmentLaunchRequiredHtml":
    "<h1>Se requiere un lanzamiento de Canvas</h1><p>Abre esta evaluación desde Canvas antes de utilizar Safe Online Exam.</p>",
  "server.page.forbiddenAssessmentTitle": "Acceso denegado",
  "server.page.forbiddenAssessmentHtml":
    "<h1>Acceso denegado</h1><p>Esta evaluación no pertenece al curso de Canvas desde el que se inició la herramienta.</p>",
  "server.page.assessmentUnavailableTitle": "Evaluación no disponible",
  "server.page.assessmentUnavailableHtml":
    "<h1>Canvas no tiene disponible esta evaluación para tu cuenta en este momento.</h1><p>Si acaba de publicarse, actualiza Canvas y vuelve a intentarlo en unos segundos. De lo contrario, solicita al docente que revise la publicación, las fechas de disponibilidad y las asignaciones diferenciadas.</p>",
  "server.page.courseUpdatingTitle": "Actualización del curso en progreso",
  "server.page.courseUpdatingHtml":
    '<h1>Actualización del curso en progreso</h1><p>Safe Online Exam está finalizando otra actualización de este curso. Tu sesión verificada de Canvas sigue activa.</p><p><a href="/lti/launch">Volver a intentar</a></p>',
  "server.lti.invalidLaunchTitle": "Lanzamiento LTI no válido",
  "server.lti.invalidLaunchHtml":
    "<h1>Lanzamiento LTI no válido</h1><p>No se pudo verificar el lanzamiento firmado de Canvas. Vuelve a abrir la herramienta desde Canvas.</p><p>Si el problema continúa, solicita a un administrador de Canvas que revise el registro de la herramienta, el identificador de despliegue, el emisor y las claves de firma de la plataforma.</p>",
  "server.lti.placementTitle": "Error de configuración de ubicación LTI de Canvas",
  "server.lti.placementHtml":
    "<h1>Error de configuración de ubicación LTI de Canvas</h1><p>El lanzamiento no incluyó los campos de contexto requeridos para su ubicación en Canvas.</p><p>Actualiza la clave de desarrollador LTI con el <code>/lti/config</code> actual de este servicio y vuelve a instalar o actualizar el registro de la aplicación en la cuenta raíz.</p>",
  "server.lti.adminRoleTitle": "Se requiere el rol de administrador de Canvas",
  "server.lti.adminRoleHtml":
    "<h1>Se requiere el rol de administrador de Canvas</h1><p>Canvas identificó al usuario como administrador de la cuenta raíz, pero no incluyó un rol de administrador estándar firmado en el lanzamiento LTI.</p><p>Confirma que el usuario tiene asignado un rol de administrador en la cuenta raíz y vuelve a abrir la herramienta.</p>",
  "server.lti.rootAdminTitle": "Se requiere administrador de la cuenta raíz de Canvas",
  "server.lti.rootAdminHtml":
    "<h1>Se requiere administrador de la cuenta raíz de Canvas</h1><p>Canvas no firmó este lanzamiento como administrador de la cuenta raíz.</p><p>Inicia sesión directamente como administrador asignado a la cuenta raíz. No utilices la herramienta mientras actúas como otro usuario ni desde una cuenta de administrador de subcuenta.</p>",
  "server.lti.adminConfigTitle": "Error de configuración del lanzamiento administrativo de Canvas",
  "server.lti.adminConfigHtml":
    "<h1>Error de configuración del lanzamiento administrativo de Canvas</h1><p>Canvas no proporcionó los identificadores de cuenta firmados que requiere el panel administrativo.</p><p>Actualiza la clave de desarrollador LTI con el <code>/lti/config</code> actual de este servicio, confirma que la aplicación está instalada en la cuenta raíz y vuelve a abrir la herramienta.</p>",
  "server.lti.cookieTitle": "Cookie de lanzamiento de Canvas bloqueada",
  "server.lti.cookieHtml":
    "<h1>Cookie de lanzamiento de Canvas bloqueada</h1><p>El navegador no devolvió la cookie de seguridad temporal creada cuando Canvas abrió esta herramienta.</p><p>Cierra las demás ventanas de lanzamiento o autorización, regresa a tu curso de Canvas y vuelve a abrir la herramienta en el mismo navegador. Si persiste el problema, abre Canvas en una ventana completa del navegador y permite las cookies de Canvas y de esta herramienta.</p>",
  "server.lti.signingKeyTitle": "Error de clave de firma de Canvas",
  "server.lti.signingKeyHtml":
    "<h1>Error de clave de firma de Canvas</h1><p>Canvas firmó este lanzamiento con una clave RSA inferior a 2048 bits, por lo que la herramienta lo rechazó.</p><p>Un administrador de Canvas debe rotar las claves de firma LTI de la plataforma, reiniciar el servicio web de Canvas y volver a abrir la herramienta para emitir un nuevo lanzamiento. No reduzcas los requisitos de verificación de firmas de la herramienta.</p>",
  "server.lti.contentUnavailableTitle": "Contenido de Canvas no disponible",
  "server.lti.contentUnavailableHtml":
    "<h1>Contenido de Canvas no disponible</h1><p>Canvas no pudo cargar el contenido del curso <strong>{courseId}</strong>.</p><p>Canvas devolvió el estado {status}. Verifica los permisos de la clave de desarrollador y vuelve a intentarlo.</p>",
  "server.lti.deploymentConfigTitle": "Se requiere configurar el despliegue LTI",
  "server.lti.deploymentConfigHtml":
    "<h1>Se requiere configurar el despliegue LTI</h1><p>Canvas inició esta herramienta con un identificador de despliegue que este servicio todavía no autoriza.</p><p>Esto suele ocurrir cuando la herramienta se instala en otro curso o cuenta de Canvas después de configurar el servicio.</p><h2>Para el administrador de Canvas y del servicio</h2><ol><li>Localiza el <code>deployment_id</code> de la aplicación externa instalada en Canvas. La API de herramientas externas de Canvas lo devuelve para la aplicación del curso o de la cuenta.</li><li>Agrega ese identificador a la lista de autorización <code>LTI_DEPLOYMENT_ID</code> del servicio sin eliminar los identificadores existentes.</li><li>Despliega una nueva revisión del servicio y vuelve a abrir esta herramienta desde Canvas.</li></ol><p>Para un despliegue de autoservicio deliberado, un administrador puede establecer <code>LTI_DEPLOYMENT_ID_CHECKING_ENABLED=false</code>. Esto acepta cualquier despliegue firmado del emisor de Canvas y del identificador de cliente configurados.</p>"
} satisfies TranslationCatalog;
