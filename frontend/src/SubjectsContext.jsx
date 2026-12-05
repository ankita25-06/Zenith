import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "./api";

const Ctx = createContext(null);
export const useSubjects = () => useContext(Ctx);

export function SubjectsProvider({ children }) {
  const [subjects, setSubjects] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setSubjects((await api.get("/api/subjects")).data);
    } catch {
      /* the sidebar just stays empty */
    }
    setLoaded(true);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  return <Ctx.Provider value={{ subjects, loaded, refresh }}>{children}</Ctx.Provider>;
}