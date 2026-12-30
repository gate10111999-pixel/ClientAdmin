import { useEffect, useRef } from "react";
import { request } from "./auth/api";
import { mountSetup } from "./guardForm";
import "./guardForm.css";

export default function GuardSetup() {
  const target = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const path = "/api/client/desk/guard-setup";
    const host = target.current!;
    let active = true;
    request(path)
      .then(({ data }) => {
        if (active)
          mountSetup(
            host,
            data,
            async (draft) =>
              (
                await request(path, {
                  site: String(draft.site),
                  revision: String(draft.revision),
                  settings: JSON.stringify(draft.settings),
                })
              ).data,
          );
      })
      .catch((e) => {
        if (active) host.textContent = e.message;
      });
    return () => {
      active = false;
      host.replaceChildren();
    };
  }, []);
  return <div ref={target}>Loading guard settings…</div>;
}
