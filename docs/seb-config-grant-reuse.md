# Reutilización controlada de grants de configuración SEB

## Problema original

SEB para Windows puede realizar más de una solicitud `HEAD` y `GET` al abrir
una configuración `.seb` protegida con contraseña. El grant original era de un
solo uso: el primer `GET` lo consumía y las solicitudes posteriores recibían
`403`. Cuando la reutilización está deshabilitada, ese comportamiento se
mantiene como mecanismo de reversión.

## Solución

La reutilización se limita a grants `seb-config-grant` emitidos para una
configuración que tiene contraseña de apertura. La elegibilidad se almacena en
el grant al emitirlo y no puede ser elegida por el navegador.

El flujo reutilizable es:

1. `HEAD` valida curso, contenido, expiración, elegibilidad y límite, sin
   iniciar la ventana ni consumir una descarga.
2. El primer `GET` inicia la ventana, reserva una descarga y prepara una única
   configuración.
3. Las descargas siguientes reutilizan los mismos bytes y el mismo handoff
   Canvas.
4. El contador se actualiza mediante `update()` y `SELECT FOR UPDATE` en
   PostgreSQL.
5. La expiración efectiva es el mínimo entre la expiración original y la
   ventana de reutilización.

Las configuraciones sin contraseña siguen siendo grants de un solo uso.

## Variables de entorno

| Variable                             | Valor predeterminado | Valores permitidos                                                                         |
| ------------------------------------ | -------------------: | ------------------------------------------------------------------------------------------ |
| `SEB_CONFIG_GRANT_REUSE_ENABLED`     |              `false` | Booleano (`true`, `false`, `1`, `0`, `yes`, `no`, `on`, `off` según la política existente) |
| `SEB_CONFIG_GRANT_REUSE_TTL_SECONDS` |                `120` | Entero entre `1` y `600`                                                                   |
| `SEB_CONFIG_GRANT_MAX_DOWNLOADS`     |                  `5` | Entero entre `1` y `20`                                                                    |

La reutilización no extiende el TTL original de 120 segundos del grant.

## Matriz de comportamiento

| Contraseña | Reutilización | `launchMode` | Resultado                            |
| ---------- | ------------- | ------------ | ------------------------------------ |
| No         | No            | `protocol`   | Grant de un solo uso y URL `sebs://` |
| No         | Sí            | `protocol`   | Grant de un solo uso y URL `sebs://` |
| Sí         | No            | `download`   | Flujo HTTP anterior, reversible      |
| Sí         | Sí            | `protocol`   | Grant reutilizable y URL `sebs://`   |

## Persistencia y concurrencia

No se modificó el comportamiento general de `TransientStateStore.consume()`.
La adquisición reutilizable usa `TransientStateStore.update()`, que en
PostgreSQL toma la fila con `SELECT FOR UPDATE`. El repositorio en memoria
mantiene una secuencia de actualización síncrona equivalente para pruebas.

El documento transitorio puede contener el estado de preparación, el contador,
los límites de tiempo, los identificadores del handoff y los bytes preparados
cifrados en Base64. No es almacenamiento permanente: su expiración sigue
siendo la del grant.

Si otra instancia está preparando la configuración, las solicitudes esperan un
período acotado. Si la instancia preparadora falla, una lease de preparación
expira y otra solicitud puede recuperar la preparación. Los fallos liberan la
lease y permiten reintentar sin crear handoffs adicionales.

## Seguridad

Las descargas posteriores vuelven a comprobar las restricciones actuales,
incluyendo fingerprint, disponibilidad, política nativa, reset de curso y
expiración. No se registran grants completos, contraseñas, tokens Canvas ni
bytes binarios.

La reutilización no se vincula obligatoriamente a una IP y no amplía permisos
del grant. Solo aplica al endpoint de configuración `.seb`.

## Cifrado

No se modificó el formato criptográfico. Continúan sin cambios `pkhs`, `pswd`,
RNCryptor v3, AES-256-CBC, PBKDF2, HMAC, RSA, GZip, Config Key y `configKeySalt`.
La advertencia de cabecera `[2,1]` frente a `[3,1]` requiere validación real
posterior con las versiones soportadas de SEB para Windows y macOS.

## Activación y reversión

Para activar gradualmente:

```text
SEB_CONFIG_GRANT_REUSE_ENABLED=true
SEB_CONFIG_GRANT_REUSE_TTL_SECONDS=120
SEB_CONFIG_GRANT_MAX_DOWNLOADS=5
```

Para revertir al flujo anterior:

```text
SEB_CONFIG_GRANT_REUSE_ENABLED=false
```

No se requiere migración SQL para activar o revertir esta funcionalidad.

## Pruebas

Las pruebas automatizadas cubren validación `HEAD`, inicio de ventana,
contador, límite, grants sin contraseña, bytes idénticos, preparación única,
recuperación de preparación, configuración y matriz de lanzamiento.

Pendiente de validación manual por TI de UTPL:

- SEB Windows 3.10.2 con certificado y contraseña de apertura.
- SEB macOS en la versión aprobada institucionalmente.
- Asociación del protocolo `sebs://` y apertura directa desde Canvas.
- Repetición de `HEAD`/`GET` y confirmación de que no aparece descarga manual.

## Consideraciones para despliegue UTPL

Activar primero en desarrollo y en un curso piloto. Verificar logs sanitizados,
contadores, errores de preparación y apertura real en Windows y macOS antes de
activar en producción. Mantener el valor `false` durante cualquier despliegue
que todavía no haya validado los clientes administrados.
