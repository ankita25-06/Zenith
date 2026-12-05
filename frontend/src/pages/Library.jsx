import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { apiError } from "../api";
import LessonCard from "../components/LessonCard";

export default function Library() {
  const [videos, setVideos] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/api/videos").then((r) => setVideos(r.data)).catch((e) => setError(apiError(e)));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!videos) return <p className="muted">Loading...</p>;

  return (
    <>
      <h1>All notes</h1>
      {videos.length === 0 ? (
        <div className="card">
          <p>Nothing here yet. Share a YouTube link, file or image in the chat.</p>
          <div className="actions"><Link className="btn btn-primary" to="/">Go to chat</Link></div>
        </div>
      ) : (
        <div className="video-list">
          {videos.map((v) => <LessonCard key={v.id} v={v} />)}
        </div>
      )}
    </>
  );
}