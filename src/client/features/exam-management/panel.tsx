import { useState } from "react";
import { actionHeaders, errorMessage, requestJson } from "../../lib/api.js";

type Reservation = {
  id: string;
  canvas_user_id: string;
  status: string;
  authorized_ip_address: string;
  initial_ip_address: string;
  last_ip_address: string;
};
type AuditEvent = {
  id: string;
  event_type: string;
  ip_address: string | null;
  created_at: string;
  reason?: string;
  authorized_by?: string;
};
export function ExamManagementPanel({
  courseId,
  assessments,
  authToken
}: {
  courseId: string;
  assessments: { id: string; title: string }[];
  authToken?: string;
}) {
  const [contentId, setContentId] = useState("");
  return (
    <section className="panel" style={{ padding: 16 }}>
      <h2>Sesiones de evaluación</h2>
      <label>
        Evaluación{" "}
        <select value={contentId} onChange={(e) => setContentId(e.target.value)}>
          <option value="">Seleccionar evaluación</option>
          {assessments.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title}
            </option>
          ))}
        </select>
      </label>
      {contentId && (
        <Reservations
          key={`${courseId}:${contentId}`}
          base={`/api/seb/exam-management/${encodeURIComponent(courseId)}/${encodeURIComponent(contentId)}`}
          authToken={authToken}
        />
      )}
    </section>
  );
}
function Reservations({ base, authToken }: { base: string; authToken?: string }) {
  const [student, setStudent] = useState("");
  const [filter, setFilter] = useState("");
  const [rows, setRows] = useState<Reservation[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [selected, setSelected] = useState<Reservation | null>(null);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [eventCursor, setEventCursor] = useState<string | null>(null);
  const [chosen, setChosen] = useState<AuditEvent | null>(null);
  const [reason, setReason] = useState("");
  const [verified, setVerified] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [risk, setRisk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await task();
    } catch (error) {
      setMessage(errorMessage(error, "No se pudo completar la operación"));
    } finally {
      setBusy(false);
    }
  }
  async function load(after?: string, studentId = filter) {
    const query = new URLSearchParams();
    if (studentId) query.set("studentId", studentId);
    if (after) query.set("after", after);
    const result = await requestJson(`${base}/sessions?${query}`);
    setRows(result.sessions || []);
    setCursor(result.nextCursor || null);
    setSelected(null);
    setChosen(null);
    setReleasing(false);
    setEvents([]);
  }
  async function history(row: Reservation, before?: string) {
    const result = await requestJson(
      `${base}/sessions/${row.id}/events${before ? `?before=${encodeURIComponent(before)}` : ""}`
    );
    setSelected(row);
    setReleasing(false);
    setEvents(result.events || []);
    setEventCursor(result.nextCursor || null);
    setChosen(null);
    setVerified(false);
    setReason("");
  }
  return (
    <div>
      <p>Una reserva vigente no confirma que el estudiante esté conectado.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setFilter(student.trim());
          void run(() => load(undefined, student.trim()));
        }}
      >
        <label>
          ID Canvas del estudiante{" "}
          <input value={student} onChange={(e) => setStudent(e.target.value)} pattern="[0-9]{1,20}" disabled={busy} />
        </label>
        <button className="button" disabled={busy}>
          Consultar / refrescar
        </button>
      </form>
      {message && <p role="status">{message}</p>}
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              <th>Estudiante</th>
              <th>Estado</th>
              <th>IP inicial</th>
              <th>IP autorizada</th>
              <th>Última IP</th>
              <th>Acción</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.canvas_user_id}</td>
                <td>{row.status}</td>
                <td>{row.initial_ip_address}</td>
                <td>{row.authorized_ip_address}</td>
                <td>{row.last_ip_address}</td>
                <td>
                  <button className="button" disabled={busy} onClick={() => void run(() => history(row))}>
                    Historial
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cursor && (
        <button className="button" disabled={busy} onClick={() => void run(() => load(cursor))}>
          Siguiente página
        </button>
      )}
      {selected && (
        <div>
          <h3>Historial — {selected.canvas_user_id}</h3>
          {events.map((event) => (
            <div key={event.id}>
              <span>
                {event.created_at} · {event.event_type} · {event.ip_address} {event.authorized_by} {event.reason}
              </span>
              {["PENDING", "ACTIVE", "DISCONNECTED"].includes(selected.status) &&
                event.ip_address &&
                ["IP_CHANGE_DENIED", "IP_SUBNET_CHANGE_DENIED"].includes(event.event_type) && (
                  <button
                    className="button"
                    disabled={busy}
                    onClick={() => {
                      setReleasing(false);
                      setChosen(event);
                      setReason("");
                      setVerified(false);
                    }}
                  >
                    Autorizar cambio
                  </button>
                )}
            </div>
          ))}
          {eventCursor && (
            <button className="button" disabled={busy} onClick={() => void run(() => history(selected, eventCursor))}>
              Eventos anteriores
            </button>
          )}
          {["PENDING", "ACTIVE", "DISCONNECTED"].includes(selected.status) && !releasing && (
            <button
              className="button"
              disabled={busy}
              onClick={() => {
                setChosen(null);
                setReason("");
                setVerified(false);
                setRisk(false);
                setReleasing(true);
              }}
            >
              Liberar reserva
            </button>
          )}
          {releasing && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!verified || !risk || !reason.trim()) return;
                void run(async () => {
                  await requestJson(`${base}/sessions/${selected.id}/release`, {
                    method: "POST",
                    headers: { "content-type": "application/json", ...actionHeaders(authToken) },
                    body: JSON.stringify({ reason, identityVerified: verified, riskAcknowledged: risk })
                  });
                  await load();
                  setMessage("Reserva liberada. No se han cerrado las sesiones existentes de Canvas.");
                });
              }}
            >
              <h3>Liberación excepcional</h3>
              <p>Esta acción permite una nueva reserva y no cierra sesiones de Canvas ya abiertas.</p>
              <label>
                Motivo{" "}
                <textarea
                  required
                  maxLength={1024}
                  value={reason}
                  disabled={busy}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={verified}
                  disabled={busy}
                  onChange={(e) => setVerified(e.target.checked)}
                />{" "}
                He verificado la identidad del estudiante.
              </label>
              <label>
                <input type="checkbox" checked={risk} disabled={busy} onChange={(e) => setRisk(e.target.checked)} />{" "}
                Comprendo el riesgo de sesiones simultáneas en Canvas.
              </label>
              <button type="submit" className="button" disabled={busy || !verified || !risk || !reason.trim()}>
                Confirmar liberación
              </button>
              <button type="button" className="button" disabled={busy} onClick={() => setReleasing(false)}>
                Cancelar
              </button>
            </form>
          )}
          {chosen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!verified || !reason.trim()) return;
                void run(async () => {
                  await requestJson(`${base}/sessions/${selected.id}/authorize-ip`, {
                    method: "POST",
                    headers: { "content-type": "application/json", ...actionHeaders(authToken) },
                    body: JSON.stringify({
                      eventId: chosen.id,
                      expectedAuthorizedIp: selected.authorized_ip_address,
                      reason,
                      identityVerified: verified
                    })
                  });
                  await load();
                  setMessage("Autorización registrada. La credencial original sigue siendo necesaria.");
                });
              }}
            >
              <h3>Confirmar autorización</h3>
              <p>
                {selected.authorized_ip_address} → {chosen.ip_address}
              </p>
              <label>
                Motivo{" "}
                <textarea
                  required
                  maxLength={1024}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={busy}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={verified}
                  onChange={(e) => setVerified(e.target.checked)}
                  disabled={busy}
                />{" "}
                He verificado la identidad del estudiante.
              </label>
              <button type="submit" className="button primary" disabled={busy || !verified || !reason.trim()}>
                Confirmar cambio
              </button>
              <button type="button" className="button" disabled={busy} onClick={() => setChosen(null)}>
                Cancelar
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
