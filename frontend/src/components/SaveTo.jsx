import { useEffect, useState } from "react";
import api from "../api";
import { useSubjects } from "../SubjectsContext";

function Row({ label, id, stacked, children }) {
  return stacked
    ? <div className="field"><label htmlFor={id}>{label}</label>{children}</div>
    : <label className="save-to" htmlFor={id}>{label}{children}</label>;
}

export default function SaveTo({ subjectId, chapterId, onChange, stacked = false }) {
  const { subjects } = useSubjects();
  const [chapters, setChapters] = useState([]);

  useEffect(() => {
    if (!subjectId) { setChapters([]); return; }
    let live = true;
    api.get(`/api/subjects/${subjectId}/chapters`)
      .then((r) => live && setChapters(r.data))
      .catch(() => live && setChapters([]));
    return () => { live = false; };
  }, [subjectId]);

  return (
    <>
      <Row label={stacked ? "Save to subject" : "Save to"} id="save-subject" stacked={stacked}>
        <select id="save-subject" value={subjectId} onChange={(e) => onChange(e.target.value, "")}>
          <option value="">No subject</option>
          {subjects.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
        </select>
      </Row>
      {subjectId && chapters.length > 0 && (
        <Row label="Chapter" id="save-chapter" stacked={stacked}>
          <select id="save-chapter" value={chapterId} onChange={(e) => onChange(subjectId, e.target.value)}>
            <option value="">No chapter</option>
            {chapters.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
          </select>
        </Row>
      )}
    </>
  );
}