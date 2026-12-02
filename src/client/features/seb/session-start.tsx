import { t } from "../../lib/i18n.js";
import { formatMessage } from "../../lib/i18n-format.js";
import { Shield } from "lucide-react";
import { useEffect, useState } from "react";
import { MessagePage } from "../../components/feedback.js";
import { readSebConfigKeyHash } from "../../lib/seb-runtime.js";
import { requestJson, errorMessage, safeSameOriginNavigationTarget } from "../../lib/api.js";
import { createSessionStartCoordinator } from "../../lib/session-start-flight.js";

const sessionStarts = createSessionStartCoordinator<Record<string, any>>();

export function SebSessionStartPage({ data }: { data: Record<string, any> }) {
  const [error, setError] = useState(typeof data.error === "string" ? data.error : "");
  useEffect(() => {
    if (data.error) return;
    let active = true;
    const path = safeSameOriginNavigationTarget(data.startPath, "");
    const flight = sessionStarts.start(path, async (diagnosticHeaders) => {
      const hash = await readSebConfigKeyHash();
      if (!hash || !path) throw new Error(t("seb.reopenQuizInSeb"));
      return requestJson(path, {
        method: "POST",
        credentials: "omit",
        headers: { "content-type": "application/json", ...diagnosticHeaders },
        body: JSON.stringify({ configKeyHash: hash })
      });
    });
    void flight.result
      .then((result) => {
        if (!active) return;
        const target = new URL(result.sessionUrl);
        if (target.protocol !== "https:" || target.origin !== data.canvasOrigin) {
          throw new Error(t("seb.invalidDestination"));
        }
        flight.redirectOnce(() => window.location.replace(target.toString()));
      })
      .catch((failure) => {
        if (active) setError(errorMessage(failure, t("seb.cannotOpenQuiz")));
      });
    return () => {
      active = false;
    };
  }, [data.error, data.startPath, data.canvasOrigin]);
  return (
    <MessagePage
      icon={<Shield />}
      title={error ? t("seb.quizNotOpened") : t("seb.openingQuiz")}
      message={error ? formatMessage("seb.sessionStartRecovery", { error }) : t("seb.connectingToCanvas")}
    />
  );
}
